import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import GuardianAlertBell from '../components/GuardianAlertBell';
import EegTelemetryView, { deriveTelemetryView } from '../components/EegTelemetryView';
import { apiFetch, apiJson } from '../utils/api';

export default function GuardianDashboardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const paramUserId = searchParams.get('user_id');
  const paramDeviceId = searchParams.get('device_id');

  const [monitoredName, setMonitoredName] = useState('User');
  const [monitoringActive, setMonitoringActive] = useState(true);
  const [telemetry, setTelemetry] = useState(null);
  const [lastUpdate, setLastUpdate] = useState('--:--:--');
  const [waveData, setWaveData] = useState(() => new Array(500).fill(2048));

  useEffect(() => {
    document.title = 'NeuroSense Live EEG Dashboard';
    if (!paramUserId) {
      navigate('/guardian/people', { replace: true });
      return undefined;
    }

    let timer = null;

    async function fetchUserData() {
      try {
        let url = `/api/guardian/user_data?user_id=${encodeURIComponent(paramUserId)}`;
        if (paramDeviceId) url += `&device_id=${encodeURIComponent(paramDeviceId)}`;
        const res = await apiFetch(url);
        if (!res.ok) {
          if (res.status === 403) {
            setMonitoringActive(false);
            if (timer) clearInterval(timer);
            alert('Access denied. Connection may have been severed by the user.');
          }
          return;
        }
        const data = await res.json();
        if (data.username) setMonitoredName(data.username);
        const eeg = data.eeg_data || null;
        setTelemetry(eeg);
        setLastUpdate(new Date().toLocaleTimeString('en-IN', { hour12: false }));

        if (eeg && eeg.connected === false) {
          setWaveData(new Array(500).fill(2048));
        } else if (eeg && eeg.samples && eeg.samples.length > 0) {
          setWaveData(eeg.samples);
        }
      } catch {
        // silent
      }
    }

    apiJson('/auth/me?role=guardian')
      .then(({ ok, data }) => {
        if (!ok || !data.authenticated || data.account_type !== 'guardian') {
          navigate('/guardian/login', { replace: true });
        } else {
          fetchUserData();
          timer = setInterval(fetchUserData, 1500);
        }
      })
      .catch(() => navigate('/guardian/login', { replace: true }));

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [navigate, paramDeviceId, paramUserId]);

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    navigate('/guardian/login');
  }

  const isConnected = monitoringActive && telemetry && telemetry.connected !== false;
  const view = deriveTelemetryView(telemetry, !monitoringActive, false);

  return (
    <div className="bg-shell">
      <div className="page">
        <div className="page-header">
          <BrandHeader
            title="NeuroSense EEG Control Center"
            subtitle="A clean, modern view for EEG waveform monitoring, band power analysis, and emotion inference."
          />
          <div className="status-summary inline">
            <div className="pill">
              <span style={{ color: isConnected ? 'var(--good)' : undefined }}>
                {monitoringActive ? '●' : '○'}
              </span>
              <strong>{monitoringActive ? 'Connected' : 'No Device'}</strong>
            </div>
            <div className="pill">
              Updated <span>{lastUpdate}</span>
            </div>
            <Link
              to={`/guardian/person?user_id=${encodeURIComponent(paramUserId || '')}`}
              className="nav-btn"
            >
              ← Back
            </Link>
            <GuardianAlertBell />
            <button type="button" className="logout-btn" onClick={logout}>
              Logout
            </button>
          </div>
        </div>

        {monitoringActive && (
          <>
            <div
              style={{
                marginBottom: '20px',
                padding: '12px 20px',
                background: 'rgba(72, 216, 164, 0.05)',
                border: '1px solid rgba(72, 216, 164, 0.15)',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: 500,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>
                Currently Monitoring:{' '}
                <strong style={{ color: 'var(--good)' }}>{monitoredName}</strong>
              </span>
              <span
                style={{
                  fontSize: '11px',
                  color: 'var(--muted)',
                  textTransform: 'uppercase',
                }}
              >
                Real-Time Updates Active
              </span>
            </div>

            <EegTelemetryView view={view} waveData={waveData} variant="guardian" />
          </>
        )}

        <footer className="page-footer">
          <span>NeuroSense · EEG emotion monitoring dashboard</span>
          <span>{isConnected ? 'Receiving live EEG updates' : 'Ready to connect'}</span>
        </footer>
      </div>
    </div>
  );
}
