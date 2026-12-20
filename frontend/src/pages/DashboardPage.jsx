import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import GuardianRequestBell from '../components/GuardianRequestBell';
import EegTelemetryView, { deriveTelemetryView } from '../components/EegTelemetryView';
import VoiceAssistantWidget from '../components/VoiceAssistantWidget';
import { apiFetch, apiJson } from '../utils/api';

export default function DashboardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedDeviceId = searchParams.get('device_id');

  const [telemetry, setTelemetry] = useState(null);
  const [serverOffline, setServerOffline] = useState(false);
  const [lastUpdate, setLastUpdate] = useState('--:--:--');
  const [waveData, setWaveData] = useState(() => new Array(500).fill(2048));

  const [currentLabel, setCurrentLabel] = useState('Unknown');
  const [sampleCounts, setSampleCounts] = useState({ Relaxed: 0, Focused: 0 });
  const [userId, setUserId] = useState('Loading...');
  const [connectedGuardians, setConnectedGuardians] = useState([]);

  async function fetchConnectedGuardians() {
    try {
      const { ok, data } = await apiJson('/api/user/connected_guardians');
      if (ok && Array.isArray(data)) setConnectedGuardians(data);
    } catch {
      // ignore
    }
  }

  async function fetchStatus() {
    try {
      const { ok, data } = await apiJson('/status');
      if (ok) {
        setCurrentLabel(data.current_label || 'Unknown');
        setSampleCounts(data.sample_counts || {});
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    document.title = 'NeuroSense Live EEG Dashboard';
    if (!selectedDeviceId) {
      navigate('/devices', { replace: true });
      return undefined;
    }

    apiJson('/auth/status?role=user')
      .then(({ ok, data }) => {
        if (!ok || !data.authenticated) navigate('/login', { replace: true });
      })
      .catch(() => navigate('/login', { replace: true }));

    apiJson('/auth/me?role=user')
      .then(({ ok, data }) => {
        if (ok) setUserId(data.user_id || 'N/A');
      })
      .catch(() => {});

    async function fetchLatest() {
      const url = selectedDeviceId
        ? `/latest?device_id=${encodeURIComponent(selectedDeviceId)}`
        : '/latest';
      try {
        const res = await apiFetch(url, { signal: AbortSignal.timeout(2000) });
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        setServerOffline(false);
        setTelemetry(data);
        setLastUpdate(new Date().toLocaleTimeString('en-IN', { hour12: false }));

        if (data.connected === false) {
          setWaveData([]);
        } else if (data.samples && data.samples.length > 0) {
          setWaveData((prev) => {
            const next = [...prev, ...data.samples];
            return next.length > 800 ? next.slice(-800) : next;
          });
        }
      } catch {
        setServerOffline(true);
        setWaveData([]);
        setLastUpdate(new Date().toLocaleTimeString('en-IN', { hour12: false }));
      }
    }

    fetchLatest();
    fetchStatus();
    fetchConnectedGuardians();

    const t1 = setInterval(fetchLatest, 1000);
    const t2 = setInterval(fetchStatus, 2000);
    const t3 = setInterval(fetchConnectedGuardians, 5000);

    return () => {
      clearInterval(t1);
      clearInterval(t2);
      clearInterval(t3);
    };
  }, [navigate, selectedDeviceId]);

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    navigate('/login');
  }

  async function setLabel(label) {
    try {
      const res = await apiFetch(`/set_label/${label}`, { method: 'POST' });
      if (res.ok) {
        setCurrentLabel(label);
        fetchStatus();
      }
    } catch {
      // ignore
    }
  }

  function copyUserID() {
    if (!userId || userId === 'Loading...' || userId === 'N/A') return;
    navigator.clipboard
      .writeText(userId)
      .then(() => alert('User ID copied to clipboard!'))
      .catch(() => {});
  }

  const isConnected = !serverOffline && telemetry && telemetry.connected !== false;
  const statusLabel = serverOffline
    ? 'Server Offline'
    : !telemetry || telemetry.connected === false
      ? 'No Device'
      : 'Connected';

  const footerStatus = serverOffline
    ? 'Unable to reach server'
    : isConnected
      ? 'Receiving live EEG updates'
      : 'ESP32 not connected — waiting for data';

  const view = deriveTelemetryView(telemetry, false, serverOffline);

  const rightExtras = (
    <>
      <div className="card">
        <div className="section-title">
          <div>
            <h2>Guardian Connection</h2>
            <p>Connect with your guardian using your unique User ID.</p>
          </div>
          <div className="status-badge">Guardian Link</div>
        </div>
        <div style={{ display: 'grid', gap: '14px' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '11px',
                color: 'var(--muted)',
                textTransform: 'uppercase',
                marginBottom: '6px',
                letterSpacing: '0.8px',
              }}
            >
              Your Unique User ID
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                style={{
                  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
                  fontSize: '18px',
                  fontWeight: 600,
                  color: 'var(--accent)',
                  background: 'rgba(255,255,255,0.04)',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  letterSpacing: '1px',
                }}
              >
                {userId}
              </div>
              <button
                type="button"
                onClick={copyUserID}
                style={{
                  padding: '8px 12px',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  color: 'var(--text)',
                  cursor: 'pointer',
                  fontSize: '13px',
                }}
              >
                Copy
              </button>
            </div>
          </div>

          <div
            style={{
              borderTop: '1px solid rgba(255,255,255,0.08)',
              paddingTop: '14px',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                color: 'var(--muted)',
                textTransform: 'uppercase',
                marginBottom: '8px',
                letterSpacing: '0.8px',
              }}
            >
              Connected Guardians
            </div>
            <div style={{ display: 'grid', gap: '10px' }}>
              {connectedGuardians.length > 0 ? (
                connectedGuardians.map((g, idx) => (
                  <div
                    key={`${g.email}-${idx}`}
                    style={{
                      background: 'rgba(72, 216, 164, 0.04)',
                      border: '1px solid rgba(72, 216, 164, 0.15)',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      fontSize: '13px',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, color: '#48d8a4' }}>● </span>
                      {g.guardian_name}
                    </div>
                    <div
                      style={{
                        fontSize: '10px',
                        color: 'var(--muted)',
                        marginTop: '2px',
                      }}
                    >
                      {g.email} | {g.phone}
                    </div>
                  </div>
                ))
              ) : (
                <div
                  style={{
                    fontSize: '13px',
                    color: 'var(--muted)',
                    fontStyle: 'italic',
                  }}
                >
                  No connected guardians
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="section-title">
          <div>
            <h2>Calibration</h2>
            <p>Collect and label EEG samples for model training.</p>
          </div>
          <div className="status-badge">Training data</div>
        </div>
        <div style={{ display: 'grid', gap: '14px' }}>
          <div>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                color: 'var(--muted)',
                textTransform: 'uppercase',
                marginBottom: '8px',
                letterSpacing: '0.8px',
              }}
            >
              Current Label
            </label>
            <div style={{ fontSize: '18px', fontWeight: 600, color: 'var(--accent)' }}>
              {currentLabel}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setLabel('Relaxed')}
              style={{
                padding: '10px',
                background: 'rgba(72,216,164,0.15)',
                border: '1px solid rgba(72,216,164,0.4)',
                borderRadius: '12px',
                color: '#48d8a4',
                cursor: 'pointer',
                fontWeight: 500,
                fontSize: '13px',
              }}
            >
              Relaxed
            </button>
            <button
              type="button"
              onClick={() => setLabel('Focused')}
              style={{
                padding: '10px',
                background: 'rgba(86,216,255,0.15)',
                border: '1px solid rgba(86,216,255,0.4)',
                borderRadius: '12px',
                color: '#56d8ff',
                cursor: 'pointer',
                fontWeight: 500,
                fontSize: '13px',
              }}
            >
              Focused
            </button>
          </div>
          <button
            type="button"
            onClick={() => navigate('/calibrate')}
            style={{
              padding: '12px 16px',
              background: 'rgba(86,216,255,0.15)',
              border: '1px solid rgba(86,216,255,0.4)',
              borderRadius: '12px',
              color: '#56d8ff',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '13px',
              width: '100%',
            }}
          >
            Calibrate
          </button>
          <div
            style={{
              padding: '10px',
              background: 'rgba(255,255,255,0.05)',
              borderRadius: '12px',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div
              style={{
                fontSize: '11px',
                color: 'var(--muted)',
                textTransform: 'uppercase',
                marginBottom: '6px',
                letterSpacing: '0.8px',
              }}
            >
              Sample Counts
            </div>
            <div style={{ display: 'grid', gap: '6px', fontSize: '13px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Relaxed:</span>
                <span style={{ color: '#48d8a4' }}>{sampleCounts.Relaxed || 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Focused:</span>
                <span style={{ color: '#56d8ff' }}>{sampleCounts.Focused || 0}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );

  return (
    <div className="bg-shell">
      <div className="page">
        <div className="page-header">
          <BrandHeader
            title="NeuroSense EEG Control Center"
            subtitle="A clean, modern view for EEG waveform monitoring, band power analysis, and emotion inference."
          />
          <div className="status-summary">
            <div className="status-row">
              <div className="pill">
                <span>{isConnected ? '●' : '○'}</span>
                <strong>{statusLabel}</strong>
              </div>
              <div className="pill">
                Updated <span>{lastUpdate}</span>
              </div>
            </div>
            <div className="status-row">
              <Link to="/devices" className="nav-btn">
                Devices
              </Link>
              <GuardianRequestBell
                variant="cyan"
                onRequestResponded={fetchConnectedGuardians}
              />
              <button type="button" className="logout-btn" onClick={logout}>
                Logout
              </button>
            </div>
          </div>
        </div>

        <EegTelemetryView
          view={view}
          waveData={waveData}
          variant="user"
          rightExtras={rightExtras}
        />

        <footer className="page-footer">
          <span>NeuroSense · EEG emotion monitoring dashboard</span>
          <span>{footerStatus}</span>
        </footer>
      </div>

      <VoiceAssistantWidget />
    </div>
  );
}
