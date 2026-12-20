import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import { apiJson } from '../utils/api';

export default function AuthPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('login');

  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const [signupUsername, setSignupUsername] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');
  const [signupLoading, setSignupLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    document.title = 'NeuroSense - Login';
    apiJson('/auth/status?role=user')
      .then(({ ok, data }) => {
        if (ok && data.authenticated) navigate('/devices', { replace: true });
      })
      .catch(() => {});
  }, [navigate]);

  function switchTab(nextTab) {
    setTab(nextTab);
    setError('');
    setSuccess('');
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    const username = loginUsername.trim();
    if (!username || !loginPassword) {
      setError('Please fill in all fields');
      return;
    }

    setLoginLoading(true);
    try {
      const { ok, data } = await apiJson('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password: loginPassword }),
      });
      if (ok && data.success) {
        setSuccess('Login successful! Redirecting...');
        setTimeout(() => navigate('/devices'), 600);
      } else {
        setError(data.detail || 'Invalid username or password');
        setLoginLoading(false);
      }
    } catch {
      setError('Cannot reach server. Is it running?');
      setLoginLoading(false);
    }
  }

  async function handleSignup(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    const username = signupUsername.trim();
    if (!username || !signupPassword || !signupConfirm) {
      setError('Please fill in all fields');
      return;
    }
    if (username.length < 3 || username.length > 20) {
      setError('Username must be 3-20 characters');
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      setError('Username can only contain letters, numbers, and underscores');
      return;
    }
    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }
    if (signupPassword !== signupConfirm) {
      setError('Passwords do not match');
      return;
    }

    setSignupLoading(true);
    try {
      const { ok, data } = await apiJson('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ username, password: signupPassword }),
      });
      if (ok && data.success) {
        setSuccess('Account created! Redirecting...');
        setTimeout(() => navigate('/devices'), 600);
      } else {
        setError(data.detail || 'Signup failed');
        setSignupLoading(false);
      }
    } catch {
      setError('Cannot reach server. Is it running?');
      setSignupLoading(false);
    }
  }

  return (
    <div className="bg-shell centered">
      <div className="auth-wrapper">
        <BrandHeader title="NeuroSense" subtitle="Brain-Computer Interface" />

        <div className="auth-card">
          <div className="tabs">
            <button
              type="button"
              className={`tab ${tab === 'login' ? 'active' : ''}`}
              onClick={() => switchTab('login')}
            >
              Login
            </button>
            <button
              type="button"
              className={`tab ${tab === 'signup' ? 'active' : ''}`}
              onClick={() => switchTab('signup')}
            >
              Sign Up
            </button>
          </div>

          {error && <div className="error-msg">{error}</div>}
          {success && <div className="success-msg">{success}</div>}

          {tab === 'login' ? (
            <form onSubmit={handleLogin}>
              <div className="form-group">
                <label>Username</label>
                <input
                  type="text"
                  value={loginUsername}
                  onChange={(e) => setLoginUsername(e.target.value)}
                  placeholder="Enter your username"
                  autoComplete="username"
                  required
                />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
              </div>
              <button type="submit" className="btn-submit" disabled={loginLoading}>
                {loginLoading ? 'Logging in...' : 'Login'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup}>
              <div className="form-group">
                <label>Username</label>
                <input
                  type="text"
                  value={signupUsername}
                  onChange={(e) => setSignupUsername(e.target.value)}
                  placeholder="3-20 characters, letters and numbers"
                  autoComplete="username"
                  required
                />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input
                  type="password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete="new-password"
                  required
                />
              </div>
              <div className="form-group">
                <label>Confirm Password</label>
                <input
                  type="password"
                  value={signupConfirm}
                  onChange={(e) => setSignupConfirm(e.target.value)}
                  placeholder="Repeat your password"
                  autoComplete="new-password"
                  required
                />
              </div>
              <button type="submit" className="btn-submit" disabled={signupLoading}>
                {signupLoading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>
          )}
        </div>

        <div className="footer-note">
          NeuroSense v2.1 — Your brain, your data.
          <br />
          Are you a Guardian? <Link to="/guardian/login">Go to Guardian Portal</Link>
        </div>
      </div>
    </div>
  );
}
