const express = require('express');
const config = require('../config');
const { getPool } = require('../db');
const {
  state,
  deviceEegData,
  deviceTimestamps,
} = require('../state');
const { requireUserSession, requireAnySession } = require('../middleware/auth');
const {
  analyzeEeg,
  getAiStatus,
  trainAiModel,
  getModelInfo,
} = require('../services/aiClient');
const { processGuardianAlerts } = require('../services/alerts');

const router = express.Router();

function validateEegPayload(body) {
  if (!body || typeof body !== 'object') return 'Invalid request body';
  const { device_id: deviceId, samples, timestamp } = body;
  if (typeof deviceId !== 'string' || deviceId.length < 3 || deviceId.length > 50) {
    return 'device_id must be 3-50 characters';
  }
  if (!Array.isArray(samples) || samples.length === 0 || samples.length > config.MAX_BATCH_SIZE) {
    return `samples must be a non-empty array of at most ${config.MAX_BATCH_SIZE} integers`;
  }
  for (const s of samples) {
    if (!Number.isInteger(s) || s < config.MIN_SAMPLE_VALUE || s > config.MAX_SAMPLE_VALUE) {
      return `sample value ${s} out of range [${config.MIN_SAMPLE_VALUE}, ${config.MAX_SAMPLE_VALUE}]`;
    }
  }
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) {
    return 'timestamp must be a finite number';
  }
  return null;
}

router.post('/data', async (req, res) => {
  const validationError = validateEegPayload(req.body);
  if (validationError) {
    return res.status(422).json({ detail: validationError });
  }

  const { device_id: deviceId, samples } = req.body;
  const pool = getPool();
  if (!pool) return res.status(503).json({ detail: 'Database not available' });

  let deviceRow = null;
  try {
    const [rows] = await pool.query(
      'SELECT device_id, user_id, device_name FROM devices WHERE device_id = ?',
      [deviceId]
    );
    deviceRow = rows[0];
  } catch (err) {
    console.error('Device lookup error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }

  if (!deviceRow) {
    return res.status(403).json({ detail: 'Device not registered' });
  }

  const canonicalDeviceId = deviceRow.device_id;
  const deviceOwner = deviceRow.user_id;
  const nowSec = Date.now() / 1000;
  state.latestDataTimestamp = nowSec;
  deviceTimestamps.set(canonicalDeviceId, nowSec);

  pool
    .query('UPDATE devices SET is_online = TRUE, last_seen = NOW() WHERE device_id = ?', [canonicalDeviceId])
    .catch((err) => console.warn('Failed to update device status:', err.message));

  let aiResult;
  try {
    aiResult = await analyzeEeg(samples, state.currentLabel);
  } catch (err) {
    console.error('AI analyze error:', err.message);
    return res.status(502).json({ detail: 'Python AI service unavailable' });
  }

  const { quality, features, emotion, confidence, valid_batch: validBatch } = aiResult;

  if (emotion !== 'unknown' && quality?.quality !== 'bad') {
    state.recentHistory.unshift({
      emotion,
      confidence,
      timestamp: new Date().toISOString(),
    });
    if (state.recentHistory.length > config.MAX_HISTORY) {
      state.recentHistory = state.recentHistory.slice(0, config.MAX_HISTORY);
    }
  }

  const prevCal = { ...state.latestData.calibration_samples };
  if (validBatch && Object.prototype.hasOwnProperty.call(prevCal, state.currentLabel)) {
    prevCal[state.currentLabel] += 1;
  }

  state.latestData = {
    samples,
    features,
    emotion,
    confidence,
    quality,
    label: state.currentLabel,
    calibration_samples: prevCal,
    history: state.recentHistory,
  };

  deviceEegData.set(canonicalDeviceId, {
    ...state.latestData,
    history: [...state.recentHistory],
    device_id: canonicalDeviceId,
    device_name: deviceRow.device_name,
  });

  if (deviceOwner && emotion !== 'unknown' && quality?.quality !== 'bad') {
    processGuardianAlerts(canonicalDeviceId, deviceOwner, emotion, confidence).catch(() => {});
  }

  return res.json(state.latestData);
});

router.get('/latest', requireAnySession, (req, res) => {
  const rawDeviceId = req.query.device_id ? String(req.query.device_id).trim() : null;
  const nowSec = Date.now() / 1000;

  if (rawDeviceId) {
    const devId = deviceEegData.has(rawDeviceId) ? rawDeviceId : rawDeviceId.toUpperCase();
    const devData = deviceEegData.get(devId);
    const devTs = deviceTimestamps.get(devId) || 0;
    const connected = nowSec - devTs < 5;
    if (devData) {
      return res.json({ ...devData, connected });
    }
    return res.json({
      connected: false,
      samples: [],
      features: {},
      emotion: 'unknown',
      confidence: 0,
      quality: { quality: 'bad', std: 0, clipping: 0, noise_50hz: 0, issues: [], score: 0 },
      history: [],
    });
  }

  const connected = nowSec - state.latestDataTimestamp < 3;
  return res.json({ ...state.latestData, connected });
});

router.post('/set_label/:emotion', requireUserSession, (req, res) => {
  const { emotion } = req.params;
  if (!config.VALID_LABELS.has(emotion)) {
    const validSorted = Array.from(config.VALID_LABELS)
      .filter((l) => l !== 'unknown')
      .sort();
    return res.status(400).json({
      detail: `Invalid label. Must be one of: ${JSON.stringify(validSorted)}`,
    });
  }
  state.currentLabel = emotion;
  return res.json({ status: `Label set to: ${emotion}` });
});

router.get('/status', requireUserSession, async (req, res) => {
  try {
    const aiStatus = await getAiStatus();
    return res.json({
      current_label: state.currentLabel,
      valid_labels: Array.from(config.VALID_LABELS),
      sample_counts: aiStatus.sample_counts || {},
      model_loaded: Boolean(aiStatus.model_loaded),
    });
  } catch (err) {
    console.error('AI status error:', err.message);
    return res.json({
      current_label: state.currentLabel,
      valid_labels: Array.from(config.VALID_LABELS),
      sample_counts: {},
      model_loaded: false,
    });
  }
});

router.post('/train', requireUserSession, async (req, res) => {
  try {
    const result = await trainAiModel();
    return res.json(result);
  } catch (err) {
    console.error('Training proxy error:', err.message);
    return res.json({ success: false, error: 'Training failed — check AI service logs for details' });
  }
});

router.get('/model/info', async (req, res) => {
  try {
    const info = await getModelInfo();
    return res.json(info);
  } catch {
    return res.json({
      error: { code: 'MODEL_META_UNREADABLE', message: 'Model metadata unavailable' },
    });
  }
});

module.exports = router;
