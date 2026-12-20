import React, { useEffect, useRef, useState } from 'react';
import { apiFetch, apiJson } from '../utils/api';

export default function GuardianRequestBell({ variant = 'cyan', onRequestResponded }) {
  const [open, setOpen] = useState(false);
  const [requests, setRequests] = useState([]);
  const wrapperRef = useRef(null);

  async function fetchRequests() {
    try {
      const { ok, data } = await apiJson('/api/user/requests');
      if (ok && Array.isArray(data)) {
        setRequests(data);
      }
    } catch {
      // ignore transient polling error
    }
  }

  useEffect(() => {
    fetchRequests();
    const timer = setInterval(fetchRequests, 5000);
    return () => clearInterval(timer);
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

  async function respondRequest(requestId, action) {
    const endpoint = action === 'accept' ? 'accept_request' : 'reject_request';
    try {
      const res = await apiFetch(`/api/user/${endpoint}`, {
        method: 'POST',
        body: JSON.stringify({ request_id: requestId }),
      });
      if (res.ok) {
        await fetchRequests();
        if (onRequestResponded) onRequestResponded();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.detail || `Failed to ${action} request`);
      }
    } catch {
      // ignore
    }
  }

  return (
    <div className="notif-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className={`notif-btn ${variant === 'amber' ? 'amber' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        title="Guardian Requests"
      >
        🔔
        {requests.length > 0 && <span className="notif-badge">{requests.length}</span>}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="notif-dropdown-header">Guardian Requests</div>
          {requests.length === 0 ? (
            <div className="notif-empty">No pending requests</div>
          ) : (
            requests.map((req) => (
              <div className="notif-item" key={req.request_id}>
                <div className="notif-item-name">{req.guardian_name}</div>
                <div className="notif-item-info">
                  {req.email}
                  {req.phone ? ` · ${req.phone}` : ''}
                </div>
                <div className="notif-item-btns">
                  <button
                    type="button"
                    className="notif-accept"
                    onClick={() => respondRequest(req.request_id, 'accept')}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="notif-reject"
                    onClick={() => respondRequest(req.request_id, 'reject')}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
