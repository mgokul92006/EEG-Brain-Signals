import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import GuardianAlertBell from '../components/GuardianAlertBell';
import { apiFetch, apiJson } from '../utils/api';

export default function GuardianPeoplePage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [connectedUsers, setConnectedUsers] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchUserId, setSearchUserId] = useState('');
  const [searchResult, setSearchResult] = useState(null);
  const [searchError, setSearchError] = useState('');
  const searchInputRef = useRef(null);

  async function fetchConnectedUsers() {
    try {
      const { ok, data } = await apiJson('/api/guardian/connected_users');
      if (ok && Array.isArray(data)) setConnectedUsers(data);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    document.title = 'NeuroSense — Guardian Portal';
    apiJson('/auth/status?role=guardian')
      .then(({ ok, data }) => {
        if (!ok || !data.authenticated) {
          navigate('/guardian/login', { replace: true });
        } else {
          apiJson('/auth/me?role=guardian')
            .then(({ ok: meOk, data: me }) => {
              if (meOk) setUsername(me.username || 'Guardian');
            })
            .catch(() => {});
          fetchConnectedUsers();
        }
      })
      .catch(() => navigate('/guardian/login', { replace: true }));

    const timer = setInterval(fetchConnectedUsers, 5000);
    return () => clearInterval(timer);
  }, [navigate]);

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus();
  }, [searchOpen]);

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {});
    navigate('/guardian/login');
  }

  async function searchUser() {
    const cleanId = searchUserId.trim();
    if (!cleanId) {
      alert('Please enter a User ID');
      return;
    }
    setSearchError('');
    setSearchResult(null);

    try {
      const res = await apiFetch(
        `/api/guardian/search_user?user_id=${encodeURIComponent(cleanId)}`
      );
      if (res.status === 404) {
        setSearchError('User not found. Check the ID format (e.g. USR-XXXXXX).');
        return;
      }
      if (!res.ok) throw new Error('Search failed');
      const data = await res.json();
      setSearchResult(data);
    } catch {
      setSearchError('Search failed. Try again.');
    }
  }

  async function sendRequest(targetUserId) {
    try {
      const { ok, data } = await apiJson('/api/guardian/send_request', {
        method: 'POST',
        body: JSON.stringify({ user_id: targetUserId }),
      });
      if (ok) {
        alert('Connection request sent!');
        searchUser();
      } else {
        alert(data.detail || 'Failed to send request');
      }
    } catch {
      alert('Error sending request');
    }
  }

  return (
    <div className="container-page">
      <div className="container">
        <div className="container-header">
          <BrandHeader
            title="NeuroSense Guardian"
            subtitle="Monitor your connected family members"
          />
          <div className="header-actions">
            <GuardianAlertBell />
            <button type="button" className="logout-btn" onClick={logout}>
              Logout
            </button>
          </div>
        </div>

        <div className="welcome">
          <h2>Welcome back, {username}</h2>
          <p>Select a person to view their devices and start monitoring.</p>
        </div>

        <div className="section-header">
          <span className="section-label">Linked Persons</span>
          <button
            type="button"
            className="add-btn"
            onClick={() => setSearchOpen((prev) => !prev)}
          >
            + Add Connection
          </button>
        </div>

        {searchOpen && (
          <div className="search-section">
            <div className="search-box">
              <h3>Connect with a User</h3>
              <p
                style={{
                  fontSize: '13px',
                  color: 'var(--muted)',
                  marginBottom: '14px',
                }}
              >
                Enter the unique User ID from your family member&apos;s NeuroSense dashboard.
              </p>
              <div className="search-row">
                <input
                  ref={searchInputRef}
                  type="text"
                  className="search-input"
                  placeholder="USR-XXXXXX"
                  maxLength={10}
                  value={searchUserId}
                  onChange={(e) => setSearchUserId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') searchUser();
                  }}
                />
                <button type="button" className="add-btn" onClick={searchUser}>
                  Search
                </button>
              </div>

              {searchError && (
                <div className="search-result">
                  <p style={{ color: 'var(--bad)' }}>{searchError}</p>
                </div>
              )}

              {searchResult && (
                <div className="search-result">
                  <div className="result-info">
                    <h4>{searchResult.username}</h4>
                    <p>{searchResult.user_id}</p>
                  </div>
                  <div>
                    {searchResult.is_connected ? (
                      <span className="result-status connected">Already Connected</span>
                    ) : searchResult.request_status === 'pending' ? (
                      <span className="result-status pending">Request Pending</span>
                    ) : searchResult.request_status === 'rejected' ? (
                      <>
                        <span className="result-status rejected">
                          Previously Rejected
                        </span>
                        <button
                          type="button"
                          className="connect-btn"
                          style={{ marginLeft: '10px' }}
                          onClick={() => sendRequest(searchResult.user_id)}
                        >
                          Send Again
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="connect-btn"
                        onClick={() => sendRequest(searchResult.user_id)}
                      >
                        Send Connection Request
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {connectedUsers.length === 0 ? (
          <div className="empty-state">
            <div className="icon">👥</div>
            <h3>No linked persons yet</h3>
            <p>Connect with a family member to start monitoring their EEG brainwave data.</p>
            <button
              type="button"
              className="add-btn"
              onClick={() => setSearchOpen(true)}
            >
              + Add Your First Connection
            </button>
          </div>
        ) : (
          <div className="cards-grid">
            {connectedUsers.map((user) => {
              const connectedDate = user.connected_at
                ? new Date(user.connected_at).toLocaleDateString()
                : 'Unknown';
              return (
                <div className="entity-card" key={user.user_id}>
                  <div className="entity-card-top">
                    <div className="person-avatar">👤</div>
                  </div>
                  <div className="entity-name">{user.username}</div>
                  <div className="entity-id">{user.user_id}</div>
                  <div className="entity-meta">Connected since {connectedDate}</div>
                  <button
                    type="button"
                    className="open-btn"
                    onClick={() =>
                      navigate(`/guardian/person?user_id=${encodeURIComponent(user.user_id)}`)
                    }
                  >
                    View Devices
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
