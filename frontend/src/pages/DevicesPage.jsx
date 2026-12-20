import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import GuardianRequestBell from '../components/GuardianRequestBell';
import { apiFetch, apiJson } from '../utils/api';

export default function DevicesPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [userId, setUserId] = useState('Loading...');
  const [copied, setCopied] = useState(false);
  const [devices, setDevices] = useState([]);

  const [registerOpen, setRegisterOpen] = useState(false);
  const [regDeviceId, setRegDeviceId] = useState('');
  const [regDeviceName, setRegDeviceName] = useState('');
  const [regError, setRegError] = useState('');
  const [regLoading, setRegLoading] = useState(false);

  const [renameTarget, setRenameTarget] = useState(null);
  const [renameValue, setRenameValue] = useState('');

  async function fetchDevices() {
    try {
      const { ok, data } = await apiJson('/api/device/list');
      if (ok) setDevices(data.devices || []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    document.title = 'NeuroSense — Select Device';
    apiJson('/auth/status?role=user')
      .then(({ ok, data }) => {
        if (!ok || !data.authenticated) navigate('/login', { replace: true });
      })
      .catch(() => navigate('/login', { replace: true }));

    apiJson('/auth/me?role=user')
      .then(({ ok, data }) => {
        if (ok) {
          setUserId(data.user_id || 'N/A');
          setUsername(data.username || 'User');
        }
      })
      .catch(() => {});

    fetchDevices();
    const timer = setInterval(fetchDevices, 5000);
    return () => clearInterval(timer);
  }, [navigate]);

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    navigate('/login');
  }

  function copyUserID() {
    if (!userId || userId === 'Loading...' || userId === 'N/A') return;
    navigator.clipboard.writeText(userId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  async function submitRegistration() {
    const cleanId = regDeviceId.trim().toUpperCase();
    const cleanName = regDeviceName.trim() || 'My EEG Device';
    if (!cleanId || cleanId.length < 3) {
      setRegError('Please enter a valid device ID.');
      return;
    }

    setRegLoading(true);
    setRegError('');
    try {
      const { ok, data } = await apiJson('/api/device/register', {
        method: 'POST',
        body: JSON.stringify({ device_id: cleanId, device_name: cleanName }),
      });
      if (ok) {
        setRegisterOpen(false);
        setRegDeviceId('');
        setRegDeviceName('');
        fetchDevices();
      } else {
        setRegError(data.detail || 'Registration failed.');
      }
    } catch {
      setRegError('Network error. Try again.');
    } finally {
      setRegLoading(false);
    }
  }

  async function saveRename() {
    if (!renameTarget) return;
    const newName = renameValue.trim();
    if (!newName) return;

    try {
      const res = await apiFetch('/api/device/rename', {
        method: 'POST',
        body: JSON.stringify({ device_id: renameTarget, new_name: newName }),
      });
      if (res.ok) {
        setRenameTarget(null);
        setRenameValue('');
        fetchDevices();
      }
    } catch {
      // ignore
    }
  }

  async function unbindDevice(deviceId) {
    if (!window.confirm('Unbind this device? You will need to re-register it.')) return;
    try {
      const res = await apiFetch('/api/device/unbind', {
        method: 'POST',
        body: JSON.stringify({ device_id: deviceId }),
      });
      if (res.ok) fetchDevices();
    } catch {
      // ignore
    }
  }

  return (
    <div className="container-page">
      {registerOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRegisterOpen(false);
          }}
        >
          <div className="modal-box">
            <h2>Register New Device</h2>
            <p className="subtitle">Enter the device ID printed on your NeuroSense product.</p>
            <input
              type="text"
              className="mono"
              placeholder="Device ID (e.g. NS-A1B2C3)"
              maxLength={50}
              value={regDeviceId}
              onChange={(e) => setRegDeviceId(e.target.value)}
              autoFocus
            />
            <input
              type="text"
              placeholder="Name your device (optional)"
              maxLength={100}
              value={regDeviceName}
              onChange={(e) => setRegDeviceName(e.target.value)}
            />
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => setRegisterOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="modal-save"
                disabled={regLoading}
                onClick={submitRegistration}
              >
                {regLoading ? 'Registering...' : 'Register Device'}
              </button>
            </div>
            <div className="modal-error">{regError}</div>
          </div>
        </div>
      )}

      {renameTarget && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenameTarget(null);
          }}
        >
          <div className="modal-box">
            <h2>Rename Device</h2>
            <input
              type="text"
              placeholder="New device name"
              maxLength={100}
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              autoFocus
            />
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </button>
              <button type="button" className="modal-save" onClick={saveRename}>
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="container">
        <div className="container-header">
          <BrandHeader title="NeuroSense" subtitle="Brain-Computer Interface" />
          <div className="header-actions">
            <GuardianRequestBell variant="amber" />
            <button type="button" className="logout-btn" onClick={logout}>
              Logout
            </button>
          </div>
        </div>

        <div className="welcome">
          <h2>Welcome back, {username}</h2>
          <p>Select a device to view live EEG data, or register a new one.</p>
        </div>

        <div className="section-header">
          <span className="section-label">Your Devices</span>
          <button
            type="button"
            className="add-btn"
            onClick={() => {
              setRegDeviceId('');
              setRegDeviceName('');
              setRegError('');
              setRegisterOpen(true);
            }}
          >
            + Add Device
          </button>
        </div>

        {devices.length === 0 ? (
          <div className="empty-state">
            <div className="icon">📡</div>
            <h3>No devices registered</h3>
            <p>Register your NeuroSense EEG device to start monitoring brainwaves.</p>
            <button
              type="button"
              className="add-btn"
              onClick={() => setRegisterOpen(true)}
            >
              + Register Your First Device
            </button>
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
                    <div className="device-actions">
                      <button
                        type="button"
                        className="device-action-btn"
                        title="Rename"
                        onClick={() => {
                          setRenameTarget(dev.device_id);
                          setRenameValue(dev.device_name || '');
                        }}
                      >
                        ✏
                      </button>
                      <button
                        type="button"
                        className="device-action-btn danger"
                        title="Unbind"
                        onClick={() => unbindDevice(dev.device_id)}
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  <div className="entity-name">{dev.device_name}</div>
                  <div className="entity-id">{dev.device_id}</div>
                  <div className="entity-meta">Last seen: {lastSeen}</div>
                  <button
                    type="button"
                    className="open-btn"
                    onClick={() =>
                      navigate(`/dashboard?device_id=${encodeURIComponent(dev.device_id)}`)
                    }
                  >
                    Open Dashboard
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="user-id-section">
          <div>
            <div className="user-id-label">Your User ID</div>
            <div className="user-id-value">{userId}</div>
          </div>
          <button type="button" className="copy-btn" onClick={copyUserID}>
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
      </div>
    </div>
  );
}
