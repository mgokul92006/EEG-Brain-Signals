import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import { apiFetch, apiJson } from '../utils/api';

export default function GuardianPersonPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const userId = searchParams.get('user_id');

  const [personName, setPersonName] = useState('');
  const [devices, setDevices] = useState([]);

  const fetchPersonDevices = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await apiFetch(
        `/api/guardian/user_devices?user_id=${encodeURIComponent(userId)}`
      );
      if (res.status === 403) {
        alert('Access denied. You may not be connected to this user.');
        navigate('/guardian/people', { replace: true });
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setDevices(Array.isArray(data) ? data : []);
    } catch {
      // ignore
    }
  }, [navigate, userId]);

  useEffect(() => {
    document.title = 'NeuroSense — Person Devices';
    if (!userId) {
      navigate('/guardian/people', { replace: true });
      return undefined;
    }

    apiJson('/auth/status?role=guardian')
      .then(({ ok, data }) => {
        if (!ok || !data.authenticated) {
          navigate('/guardian/login', { replace: true });
        } else {
          fetchPersonDevices();
        }
      })
      .catch(() => navigate('/guardian/login', { replace: true }));

    apiJson('/api/guardian/connected_users')
      .then(({ ok, data }) => {
        if (ok && Array.isArray(data)) {
          const match = data.find((u) => u.user_id === userId);
          if (match?.username) setPersonName(match.username);
        }
      })
      .catch(() => {});

    const timer = setInterval(fetchPersonDevices, 5000);
    return () => clearInterval(timer);
  }, [fetchPersonDevices, navigate, userId]);

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    navigate('/guardian/login');
  }

  return (
    <div className="container-page">
      <div className="container">
        <div className="container-header">
          <BrandHeader
            title="NeuroSense Guardian"
            subtitle="Monitor connected family devices"
          />
          <button type="button" className="logout-btn" onClick={logout}>
            Logout
          </button>
        </div>

        <Link to="/guardian/people" className="back-link">
          ← Back to Linked Persons
        </Link>

        <div className="welcome">
          <h2>{personName ? `${personName} — EEG Devices` : 'EEG Devices'}</h2>
          <p>Select a device to start monitoring this person&apos;s live brainwave data.</p>
        </div>

        <div className="section-header">
          <span className="section-label">Devices</span>
        </div>

        {devices.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📡</div>
            <h3>No devices registered</h3>
            <p>This person hasn&apos;t registered any NeuroSense EEG devices yet.</p>
            <Link
              to="/guardian/people"
              className="monitor-btn"
              style={{ maxWidth: '240px' }}
            >
              ← Back to Linked Persons
            </Link>
          </div>
        ) : (
          <div className="cards-grid">
            {devices.map((dev) => {
              const isOnline = Boolean(dev.is_online);
              const lastSeen = dev.last_seen
                ? new Date(dev.last_seen).toLocaleString()
                : 'Never';
              return (
                <div className="entity-card" key={dev.device_id}>
                  <div className="entity-card-top">
                    <div className="device-status">
                      <span className={`device-dot ${isOnline ? 'online' : 'offline'}`} />
                      <span className={`status-text-dot ${isOnline ? 'online' : 'offline'}`}>
                        {isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  </div>
                  <div className="entity-name">{dev.device_name}</div>
                  <div className="entity-id">{dev.device_id}</div>
                  <div className="entity-meta">Last seen: {lastSeen}</div>
                  <button
                    type="button"
                    className="monitor-btn"
                    onClick={() =>
                      navigate(
                        `/guardian/dashboard?user_id=${encodeURIComponent(userId)}&device_id=${encodeURIComponent(dev.device_id)}`
                      )
                    }
                  >
                    Monitor
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
