from dotenv import load_dotenv
load_dotenv()

import asyncio
import csv
import json
import logging
import os
import stat
import tempfile
from datetime import datetime
from typing import List

import joblib
import numpy as np
import pandas as pd
import scipy.signal as signal
from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel, Field, model_validator
from scipy.signal import welch

LOG_LEVEL = os.environ.get("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("neurosense.ai")

SAMPLING_RATE = 256
DATA_DIR = "data"
MODEL_DIR = "models"
CSV_FILE = os.path.join(DATA_DIR, "personal_eeg_data.csv")
VALID_LABELS = {"Relaxed", "Focused", "Positive", "Negative", "Calm", "Stressed", "unknown"}

FLAT_SIGNAL_STD_THRESHOLD = 5
CLIPPING_RATIO_THRESHOLD = 0.10
CLIPPING_LOW = 10
CLIPPING_HIGH = 4085
NOISE_50HZ_THRESHOLD = 0.5
HIGH_VARIANCE_THRESHOLD = 2000
MIN_QUALITY_SCORE = 30

MIN_SAMPLE_VALUE = 0
MAX_SAMPLE_VALUE = 4095
MAX_BATCH_SIZE = 1024

AI_SERVICE_HOST = os.environ.get("AI_SERVICE_HOST", "127.0.0.1")
AI_SERVICE_PORT = int(os.environ.get("AI_SERVICE_PORT", "8002"))

BANDS = {
    "delta": (0.5, 4),
    "theta": (4, 8),
    "alpha": (8, 13),
    "beta": (13, 30),
    "gamma": (30, 45),
}

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(MODEL_DIR, exist_ok=True)

_csv_lock = asyncio.Lock()
_training_lock = asyncio.Lock()
_cached_model = None
_cached_model_path = None

app = FastAPI(title="NeuroSense AI Service", version="2.1.0")


def extract_features(samples: List[int]) -> dict:
    data = np.array(samples, dtype=float)
    data -= np.mean(data)

    nyquist = SAMPLING_RATE / 2
    low = max(0.5 / nyquist, 0.001)
    high = min(45 / nyquist, 0.999)
    b, a = signal.butter(4, [low, high], btype="bandpass")
    filtered = signal.filtfilt(b, a, data)

    freqs, psd = welch(filtered, fs=SAMPLING_RATE, nperseg=min(256, len(filtered)))

    powers = {}
    for name, band_range in BANDS.items():
        band_mask = (freqs >= band_range[0]) & (freqs <= band_range[1])
        powers[name] = np.mean(psd[band_mask]) if band_mask.any() else 0.0

    total = sum(powers.values()) + 1e-9
    normalized = {k: round(v / total * 100, 2) for k, v in powers.items()}

    return {
        **normalized,
        "variance": round(float(np.var(filtered)), 4),
    }


def check_signal_quality(samples: list) -> dict:
    data = np.array(samples, dtype=float)
    issues = []
    quality = "good"
    score = 100

    if np.std(data) < FLAT_SIGNAL_STD_THRESHOLD:
        issues.append("Flat signal — electrode may be detached")
        quality = "bad"
        score -= 50

    clip_count = np.sum((data < CLIPPING_LOW) | (data > CLIPPING_HIGH))
    if clip_count > len(data) * CLIPPING_RATIO_THRESHOLD:
        issues.append(f"Clipping detected ({clip_count} samples)")
        quality = "bad"
        score -= 30

    fft_vals = np.abs(np.fft.rfft(data))
    fft_freq = np.fft.rfftfreq(len(data), 1.0 / SAMPLING_RATE)
    idx_50hz = np.argmin(np.abs(fft_freq - 50))
    total_power = np.sum(fft_vals)
    noise_50hz = fft_vals[idx_50hz] / (total_power + 1e-9)

    if noise_50hz > NOISE_50HZ_THRESHOLD:
        issues.append("High 50Hz interference")
        quality = "warn" if quality != "bad" else quality
        score -= 20

    if np.std(data) > HIGH_VARIANCE_THRESHOLD:
        issues.append("High variance — possible movement artifact")
        quality = "warn" if quality != "bad" else quality
        score -= 15

    score = max(0, score)

    return {
        "quality": quality,
        "std": round(float(np.std(data)), 2),
        "clipping": int(clip_count),
        "noise_50hz": round(float(noise_50hz * 100), 1),
        "issues": issues,
        "score": score,
    }


def is_valid_batch(samples: list, quality: dict) -> bool:
    if quality["quality"] == "bad":
        return False
    if quality["score"] < MIN_QUALITY_SCORE:
        return False
    return True


def _check_model_permissions(path: str) -> bool:
    try:
        file_stat = os.stat(path)
        if file_stat.st_mode & (stat.S_IROTH | stat.S_IWOTH):
            logger.warning(f"Model file {path} is world-readable/writable — consider tightening permissions")
        return True
    except OSError:
        return False


def load_model():
    global _cached_model, _cached_model_path
    model_path = os.path.join(MODEL_DIR, "emotion_model.pkl")
    le_path = os.path.join(MODEL_DIR, "label_encoder.pkl")

    if _cached_model is not None and _cached_model_path == model_path:
        return _cached_model

    if os.path.exists(model_path):
        if not _check_model_permissions(model_path):
            logger.error("Model file has insecure permissions — refusing to load")
            return None, None
        try:
            model = joblib.load(model_path)
            le = joblib.load(le_path) if os.path.exists(le_path) else None
            _cached_model = (model, le)
            _cached_model_path = model_path
            logger.info("Model loaded and cached")
            return model, le
        except Exception as e:
            logger.error(f"Failed to load model: {e}")
            return None, None
    return None, None


def _read_csv_sample_counts() -> dict:
    sample_counts = {}
    if os.path.exists(CSV_FILE):
        try:
            with open(CSV_FILE, "r") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    lbl = row.get("emotion_label", "unknown")
                    sample_counts[lbl] = sample_counts.get(lbl, 0) + 1
        except IOError as e:
            logger.error(f"Failed to read CSV: {e}")
    return sample_counts


class AnalyzePayload(BaseModel):
    samples: List[int] = Field(..., max_length=MAX_BATCH_SIZE)
    current_label: str = "unknown"

    @model_validator(mode="after")
    def check_samples(self):
        if not self.samples:
            raise ValueError("samples cannot be empty")
        for s in self.samples:
            if not (MIN_SAMPLE_VALUE <= s <= MAX_SAMPLE_VALUE):
                raise ValueError(f"sample value {s} out of range [{MIN_SAMPLE_VALUE}, {MAX_SAMPLE_VALUE}]")
        return self


class TTSPayload(BaseModel):
    text: str


@app.get("/ai/health")
async def ai_health():
    return {"status": "ok", "model_loaded": _cached_model is not None}


@app.post("/ai/analyze")
async def ai_analyze(payload: AnalyzePayload):
    label = payload.current_label if payload.current_label in VALID_LABELS else "unknown"

    quality = check_signal_quality(payload.samples)
    features = extract_features(payload.samples)
    features["signal_quality"] = quality["score"]

    emotion = "unknown"
    confidence = 0

    if quality["quality"] != "bad":
        model, le = load_model()
        if model is not None:
            try:
                alpha_beta_ratio = features["alpha"] / (features["beta"] + 0.1)
                theta_beta_ratio = features["theta"] / (features["beta"] + 0.1)
                high_freq_power = features["beta"] + features["gamma"]
                low_freq_power = features["alpha"] + features["theta"]
                X = pd.DataFrame(
                    [[
                        features["alpha"], features["beta"], features["theta"],
                        features["delta"], features["gamma"],
                        features["variance"], features["signal_quality"],
                        alpha_beta_ratio, theta_beta_ratio,
                        high_freq_power, low_freq_power,
                    ]],
                    columns=[
                        "alpha", "beta", "theta", "delta", "gamma",
                        "variance", "signal_quality",
                        "alpha_beta_ratio", "theta_beta_ratio",
                        "high_freq_power", "low_freq_power",
                    ],
                )
                pred = model.predict(X)[0]
                proba = model.predict_proba(X)[0]
                if isinstance(pred, (int, np.integer)) and le:
                    emotion = le.inverse_transform([pred])[0]
                else:
                    emotion = str(pred)
                confidence = round(float(max(proba)) * 100, 1)
            except Exception as e:
                logger.error(f"Prediction error: {e}", exc_info=True)

    valid_batch = is_valid_batch(payload.samples, quality)
    if valid_batch:
        async with _csv_lock:
            try:
                file_exists = os.path.exists(CSV_FILE)
                needs_newline = False
                if file_exists and os.path.getsize(CSV_FILE) > 0:
                    with open(CSV_FILE, "rb") as rf:
                        rf.seek(-1, os.SEEK_END)
                        needs_newline = rf.read(1) not in (b"\n", b"\r")
                with open(CSV_FILE, "a", newline="") as f:
                    if needs_newline:
                        f.write("\n")
                    writer = csv.writer(f)
                    if not file_exists or os.path.getsize(CSV_FILE) == 0:
                        writer.writerow([
                            "timestamp", "alpha_power", "beta_power", "theta_power",
                            "delta_power", "gamma_power", "raw_variance",
                            "signal_quality", "emotion_label",
                        ])
                    writer.writerow([
                        datetime.now().isoformat(),
                        features["alpha"], features["beta"], features["theta"],
                        features["delta"], features["gamma"],
                        features["variance"], quality["score"],
                        label,
                    ])
            except IOError as e:
                logger.error(f"Failed to write CSV: {e}")

    return {
        "quality": quality,
        "features": features,
        "emotion": emotion,
        "confidence": confidence,
        "valid_batch": valid_batch,
        "model_loaded": _cached_model is not None,
    }


@app.get("/ai/status")
async def ai_status():
    return {
        "sample_counts": _read_csv_sample_counts(),
        "model_loaded": _cached_model is not None,
    }


@app.post("/ai/train")
async def ai_train():
    sample_counts = _read_csv_sample_counts()
    total = sum(v for k, v in sample_counts.items() if k != "unknown")
    if total < 50:
        return {"success": False, "error": f"Not enough data. Found {total} samples, need at least 50."}

    if _training_lock.locked():
        return {"success": False, "error": "Training already in progress. Please wait."}

    try:
        async with _training_lock:
            import train
            async with _csv_lock:
                result = await asyncio.to_thread(train.train_model)

        global _cached_model
        _cached_model = None
        return result
    except Exception as e:
        logger.error(f"Training error: {e}", exc_info=True)
        return {"success": False, "error": "Training failed — check server logs for details"}


@app.get("/ai/model-info")
async def ai_model_info():
    meta_path = os.path.join(MODEL_DIR, "model_metadata.json")
    if os.path.exists(meta_path):
        try:
            with open(meta_path, "r") as f:
                return json.load(f)
        except (IOError, json.JSONDecodeError):
            return {"error": {"code": "MODEL_META_UNREADABLE", "message": "Model metadata unavailable"}}
    return {"error": {"code": "NO_MODEL", "message": "No trained model found"}}


@app.post("/ai/tts")
async def ai_tts(payload: TTSPayload):
    text = payload.text.strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text required")
    if len(text) > 500:
        raise HTTPException(status_code=400, detail="Text too long (max 500 characters)")

    tmp_path = None
    try:
        from piper import PiperVoice
        voice = PiperVoice.load("en_US-amy-medium.onnx")
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as f:
            tmp_path = f.name
            voice.synthesize(text, f.name)
        with open(tmp_path, "rb") as f:
            audio_bytes = f.read()
        return Response(content=audio_bytes, media_type="audio/wav")
    except Exception as e:
        logger.error(f"TTS error: {e}")
        raise HTTPException(status_code=500, detail="TTS unavailable")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=AI_SERVICE_HOST, port=AI_SERVICE_PORT)
