import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import { apiFetch, apiJson } from '../utils/api';

const TIERS = [
  {
    name: 'Core States',
    min_samples: 0,
    modes: [
      {
        label: 'Relaxed',
        instruction: 'Close your eyes. Breathe slowly.\nClear your mind. Think of nothing.',
        color: '#56d8ff',
        emoji: '😌',
      },
      {
        label: 'Focused',
        instruction:
          'Solve mentally:\n  15 x 23 = ?\n  8 x 17 = ?\n  34 x 12 = ?\n  27 x 16 = ?\n\nKeep your mind sharp.',
        color: '#7d8bff',
        emoji: '🎯',
      },
    ],
  },
  {
    name: 'Emotional States',
    min_samples: 50,
    modes: [
      {
        label: 'Positive',
        instruction:
          'Think of something that makes you genuinely happy.\nA memory, a person, an achievement.\nLet the good feeling spread.',
        color: '#f7b64c',
        emoji: '😊',
      },
      {
        label: 'Negative',
        instruction:
          'Think of something mildly frustrating.\nAnnoying traffic, a rude comment, a small injustice.\nFeel the irritation.',
        color: '#ff6b7f',
        emoji: '😟',
      },
    ],
  },
  {
    name: 'Advanced States',
    min_samples: 50,
    modes: [
      {
        label: 'Calm',
        instruction:
          'Sit quietly. Focus on the present moment.\nNo thoughts, no expectations.\nJust being here, now.',
        color: '#48d8a4',
        emoji: '😺',
      },
      {
        label: 'Stressed',
        instruction:
          "Think of a deadline approaching.\nSomething urgent you're behind on.\nFeel the pressure building.",
        color: '#ff6b7f',
        emoji: '😰',
      },
    ],
  },
];

function getUnlockedLabels(counts) {
  const unlocked = new Set();
  for (const tier of TIERS) {
    if (tier.min_samples > 0) {
      const allMet = Array.from(unlocked).every(
        (label) => (counts[label] || 0) >= tier.min_samples
      );
      if (!allMet) break;
    }
    tier.modes.forEach((m) => unlocked.add(m.label));
  }
  return unlocked;
}

export default function CalibratePage() {
  const navigate = useNavigate();
  const [counts, setCounts] = useState({});
  const [footerStatus, setFooterStatus] = useState('Loading...');

  const [recordingLabel, setRecordingLabel] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recCount, setRecCount] = useState(0);
  const [recQuality, setRecQuality] = useState(null);

  const [training, setTraining] = useState(false);
  const [trainResult, setTrainResult] = useState(null);
  const [trainError, setTrainError] = useState('');

  const recTimersRef = useRef({ timer: null, poll: null });

  const fetchStatus = useCallback(async () => {
    try {
      const { ok, data } = await apiJson('/status');
      if (ok) {
        setCounts(data.sample_counts || {});
        setFooterStatus(data.model_loaded ? 'Model loaded' : 'No model trained yet');
      } else {
        setFooterStatus('Server unreachable');
      }
    } catch {
      setFooterStatus('Server unreachable');
    }
  }, []);

  const stopRecording = useCallback(async () => {
    try {
      await apiFetch('/set_label/unknown', { method: 'POST' });
    } catch {
      // ignore
    }
    if (recTimersRef.current.timer) clearInterval(recTimersRef.current.timer);
    if (recTimersRef.current.poll) clearInterval(recTimersRef.current.poll);
    recTimersRef.current = { timer: null, poll: null };
    setRecordingLabel(null);
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    document.title = 'NeuroSense - Calibration';
    apiJson('/auth/status?role=user')
      .then(({ ok, data }) => {
        if (!ok || !data.authenticated) navigate('/login', { replace: true });
      })
      .catch(() => navigate('/login', { replace: true }));

    fetchStatus();
    const timer = setInterval(fetchStatus, 2000);
    return () => {
      clearInterval(timer);
      if (recTimersRef.current.timer) clearInterval(recTimersRef.current.timer);
      if (recTimersRef.current.poll) clearInterval(recTimersRef.current.poll);
    };
  }, [fetchStatus, navigate]);

  useEffect(() => {
    function handleKey(e) {
      if (e.key === 'Escape' && recordingLabel) {
        stopRecording();
      }
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [recordingLabel, stopRecording]);

  async function startRecording(label) {
    try {
      await apiFetch(`/set_label/${label}`, { method: 'POST' });
      setRecordingLabel(label);
      setElapsedSeconds(0);
      setRecCount(0);
      setRecQuality(null);

      if (recTimersRef.current.timer) clearInterval(recTimersRef.current.timer);
      if (recTimersRef.current.poll) clearInterval(recTimersRef.current.poll);

      recTimersRef.current.timer = setInterval(() => {
        setElapsedSeconds((s) => s + 1);
      }, 1000);

      recTimersRef.current.poll = setInterval(async () => {
        try {
          const { ok, data } = await apiJson('/latest');
          if (ok) {
            setRecCount(data.calibration_samples?.[label] || 0);
            if (data.quality) setRecQuality(data.quality);
          }
        } catch {
          // ignore
        }
      }, 1000);

      fetchStatus();
    } catch {
      // ignore
    }
  }

  async function trainModel() {
    setTraining(true);
    setTrainResult(null);
    setTrainError('');
    try {
      const { data } = await apiJson('/train', { method: 'POST' });
      if (data.success) {
        setTrainResult(data);
      } else {
        setTrainError(data.error || 'Training failed');
      }
    } catch {
      setTrainError('Cannot reach server. Is it running?');
    } finally {
      setTraining(false);
    }
  }

  const unlockedSet = getUnlockedLabels(counts);
  const allModes = TIERS.flatMap((t) => t.modes);
  const total = Object.values(counts).reduce((sum, v) => sum + v, 0);
  const modesRecorded = allModes.filter(
    (m) => unlockedSet.has(m.label) && (counts[m.label] || 0) > 0
  ).length;
  const canTrain = total >= 50;

  const activeMode = allModes.find((m) => m.label === recordingLabel);
  const formattedTimer = `${String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:${String(
    elapsedSeconds % 60
  ).padStart(2, '0')}`;

  return (
    <div className="bg-shell">
      <div className="page narrow">
        <div className="page-header">
          <BrandHeader
            title="EEG Calibration"
            subtitle="Record labeled data to train the emotion model"
          />
          <Link to="/devices" className="back-btn">
            ← Back to Devices
          </Link>
        </div>

        <div className="summary-bar">
          <div className="summary-card">
            <div className="label">Total Samples</div>
            <div className="value">{total}</div>
            <div className="sub">collected</div>
          </div>
          <div className="summary-card">
            <div className="label">Modes Recorded</div>
            <div className="value">
              {modesRecorded}/{unlockedSet.size}
            </div>
            <div className="sub">of available</div>
          </div>
          <div className="summary-card">
            <div className="label">Status</div>
            <div
              className="value"
              style={{
                fontSize: '18px',
                color:
                  total >= 200 ? 'var(--good)' : total >= 50 ? 'var(--warn)' : 'var(--bad)',
              }}
            >
              {total >= 200 ? 'Ready' : total >= 50 ? 'Partial' : 'Need Data'}
            </div>
            <div className="sub">
              {total >= 200 ? 'Can train model' : 'Collect more samples'}
            </div>
          </div>
          <div
            className={`summary-card clickable ${canTrain ? '' : 'locked'}`}
            onClick={canTrain ? trainModel : undefined}
          >
            <div className="label">Model</div>
            <div className="value" style={{ fontSize: '16px', color: 'var(--good)' }}>
              📊 Train
            </div>
            <div className="sub">
              {canTrain ? 'Train with your data' : 'Need 50+ samples'}
            </div>
          </div>
        </div>

        {TIERS.map((tier) => {
          const allUnlocked =
            tier.min_samples === 0 ||
            tier.modes.every((m) => unlockedSet.has(m.label));
          const anyLocked = tier.modes.some((m) => !unlockedSet.has(m.label));

          return (
            <div className="tier" key={tier.name}>
              <div className="tier-header">
                <span className="tier-title">
                  {allUnlocked ? '🔓' : '🔒'} {tier.name}
                </span>
                <span className={`tier-badge ${allUnlocked ? 'unlocked' : 'locked'}`}>
                  {allUnlocked ? 'Unlocked' : 'Locked'}
                </span>
                {anyLocked && tier.min_samples > 0 && (
                  <span className="tier-unlock-info">
                    Collect {tier.min_samples}+ samples on each core mode to unlock
                  </span>
                )}
              </div>

              <div className="mode-grid">
                {tier.modes.map((mode) => {
                  const isUnlocked = unlockedSet.has(mode.label);
                  const count = counts[mode.label] || 0;
                  const pct = Math.min(100, (count / 200) * 100);
                  const isRecording = recordingLabel === mode.label;

                  return (
                    <div
                      key={mode.label}
                      className={`mode-card ${isUnlocked ? '' : 'locked'} ${
                        isRecording ? 'recording' : ''
                      }`}
                    >
                      <div className="mode-header">
                        <span className="mode-label" style={{ color: mode.color }}>
                          {mode.emoji} {mode.label}
                        </span>
                        <span className="mode-count">
                          <strong>{count}</strong> samples
                        </span>
                      </div>
                      <div
                        className="mode-instruction"
                        style={{ borderLeftColor: mode.color }}
                      >
                        {mode.instruction}
                      </div>
                      <div className="progress-bar">
                        <div
                          className="progress-fill"
                          style={{ width: `${pct}%`, background: mode.color }}
                        />
                      </div>
                      <div className="mode-actions">
                        {isRecording ? (
                          <button
                            type="button"
                            className="btn btn-stop"
                            onClick={stopRecording}
                          >
                            ■ Stop Recording
                          </button>
                        ) : isUnlocked ? (
                          <button
                            type="button"
                            className="btn btn-start"
                            disabled={Boolean(recordingLabel)}
                            onClick={() => startRecording(mode.label)}
                          >
                            ● Record
                          </button>
                        ) : (
                          <button type="button" className="btn btn-start" disabled>
                            🔒 Locked
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <footer className="page-footer">
          <span>NeuroSense Calibration</span>
          <span>{footerStatus}</span>
        </footer>
      </div>

      {recordingLabel && (
        <div className="overlay-backdrop">
          <div className="recording-panel">
            <div className="recording-dot" />
            <div className="recording-label">{recordingLabel}</div>
            <div className="recording-timer">{formattedTimer}</div>
            <div className="recording-instruction">
              {activeMode ? activeMode.instruction : 'Follow the instruction...'}
            </div>
            <div className="recording-sample-count">
              Samples collected: <strong>{recCount}</strong>
            </div>
            {recQuality && (
              <div className={`recording-quality ${recQuality.quality}`}>
                <span>
                  {recQuality.quality === 'good'
                    ? `Good signal (Score: ${recQuality.score})`
                    : recQuality.quality === 'warn'
                      ? `Warning (Score: ${recQuality.score})`
                      : `Poor signal (Score: ${recQuality.score})`}
                </span>
                {recQuality.quality !== 'good' && recQuality.issues?.length > 0 && (
                  <div className="recording-issues">{recQuality.issues.join(' | ')}</div>
                )}
              </div>
            )}
            <button
              type="button"
              className="btn-recording-stop"
              onClick={stopRecording}
            >
              Stop Recording
            </button>
          </div>
        </div>
      )}

      {training && (
        <div className="overlay-backdrop">
          <div className="training-panel">
            <div className="spinner-large" />
            <div className="training-title">Training Model...</div>
            <div className="training-detail">
              This may take 10-30 seconds.
              <br />
              Training Random Forest, Gradient Boosting, and XGBoost.
            </div>
          </div>
        </div>
      )}

      {(trainResult || trainError) && (
        <div className="overlay-backdrop">
          <div className="result-panel">
            <div
              className="result-icon"
              style={{ color: trainResult ? 'var(--good)' : 'var(--bad)' }}
            >
              {trainResult ? '✓' : '✗'}
            </div>
            <div
              className="result-title"
              style={{ color: trainResult ? 'var(--good)' : 'var(--bad)' }}
            >
              {trainResult ? 'Training Complete' : 'Training Failed'}
            </div>

            {trainResult ? (
              <>
                <div className="result-grid">
                  <div className="result-item">
                    <span className="result-label">Best Model</span>
                    <span className="result-value">{trainResult.best_model}</span>
                  </div>
                  <div className="result-item">
                    <span className="result-label">Accuracy</span>
                    <span className="result-value">
                      {(trainResult.accuracy * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="result-item">
                    <span className="result-label">Train Samples</span>
                    <span className="result-value">{trainResult.train_samples}</span>
                  </div>
                  <div className="result-item">
                    <span className="result-label">Test Samples</span>
                    <span className="result-value">{trainResult.test_samples}</span>
                  </div>
                  <div className="result-item" style={{ gridColumn: 'span 2' }}>
                    <span className="result-label">Classes</span>
                    <span className="result-value">{trainResult.classes.join(', ')}</span>
                  </div>
                </div>

                <div className="result-comparison">
                  <table>
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th>Accuracy</th>
                        <th>CV Std</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trainResult.models_compared.map((m) => {
                        const isBest = m.name === trainResult.best_model;
                        return (
                          <tr key={m.name} className={isBest ? 'best' : ''}>
                            <td>{`${isBest ? '★ ' : ''}${m.name}`}</td>
                            <td>{`${(m.accuracy * 100).toFixed(1)}%`}</td>
                            <td>{`±${(m.cv_std * 100).toFixed(1)}%`}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="result-saved">Saved to: {trainResult.saved_to}</div>
              </>
            ) : (
              <div className="result-error">{trainError}</div>
            )}

            <button
              type="button"
              className="btn-result"
              onClick={() => {
                setTrainResult(null);
                setTrainError('');
                fetchStatus();
              }}
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
