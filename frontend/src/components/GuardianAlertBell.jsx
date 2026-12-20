import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, apiJson } from '../utils/api';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

export default function GuardianAlertBell() {
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const wrapperRef = useRef(null);
  const navigate = useNavigate();

  async function fetchUnreadCount() {
    try {
      const { ok, data } = await apiJson('/api/guardian/alerts/unread-count');
      if (ok) setUnreadCount(data.unread_count || 0);
    } catch {
      // ignore
    }
  }

  async function fetchAlerts() {
    try {
      const { ok, data } = await apiJson('/api/guardian/alerts?limit=20');
      if (ok) setAlerts(data.alerts || []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    fetchUnreadCount();
    const timer = setInterval(fetchUnreadCount, 5000);

    const pushTimer = setTimeout(async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        await navigator.serviceWorker.ready;
        const { ok, data } = await apiJson('/api/guardian/push/vapid-public-key');
        if (!ok || !data.public_key) return;
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(data.public_key),
        });
        await apiFetch('/api/guardian/push/subscribe', {
          method: 'POST',
          body: JSON.stringify({
            endpoint: sub.endpoint,
            p256dh: btoa(String.fromCharCode(...new Uint8Array(sub.getKey('p256dh')))),
            auth_key: btoa(String.fromCharCode(...new Uint8Array(sub.getKey('auth')))),
          }),
        });
      } catch {
        // Push registration is optional
      }
    }, 3000);

    return () => {
      clearInterval(timer);
      clearTimeout(pushTimer);
    };
  }, []);

  useEffect(() => {
    function handleDocClick(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('click', handleDocClick);
    return () => document.removeEventListener('click', handleDocClick);
  }, []);

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next) fetchAlerts();
  }

  async function handleAlertClick(alertItem) {
    if (!alertItem.is_read) {
      apiFetch(`/api/guardian/alerts/${alertItem.alert_id}/read`, { method: 'POST' }).catch(() => {});
      setAlerts((prev) =>
        prev.map((a) => (a.alert_id === alertItem.alert_id ? { ...a, is_read: true } : a))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setOpen(false);
    navigate(
      `/guardian/dashboard?user_id=${encodeURIComponent(alertItem.user_id)}&device_id=${encodeURIComponent(alertItem.device_id)}`
    );
  }

  async function markAllRead() {
    try {
      const res = await apiFetch('/api/guardian/alerts/read-all', { method: 'POST' });
      if (res.ok) {
        setAlerts((prev) => prev.map((a) => ({ ...a, is_read: true })));
        setUnreadCount(0);
      }
    } catch {
      // ignore
    }
  }

  return (
    <div className="notif-wrapper" ref={wrapperRef}>
      <button type="button" className="notif-btn" onClick={handleToggle} aria-label="Alerts">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notif-dropdown" style={{ width: '380px' }}>
          <div className="notif-dropdown-header">
            <span>Notifications</span>
            <button
              type="button"
              onClick={markAllRead}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent)',
                cursor: 'pointer',
                fontSize: '12px',
              }}
            >
              Mark all read
            </button>
          </div>
          {alerts.length === 0 ? (
            <div className="notif-empty">No notifications</div>
          ) : (
            alerts.map((a) => {
              const icon = a.alert_type === 'sustained' ? '🔴' : '🟡';
              let timeStr = '';
              try {
                timeStr = new Date(a.created_at).toLocaleString();
              } catch {
                timeStr = '';
              }
              return (
                <div
                  key={a.alert_id}
                  className={`alert-item ${a.is_read ? '' : 'unread'}`}
                  onClick={() => handleAlertClick(a)}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="alert-title">
                      {icon} {a.username || a.user_id} — {a.emotion}
                    </div>
                    <div className="alert-body">{a.message || ''}</div>
                    <div className="alert-time">{timeStr}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
