import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import BrandHeader from '../components/BrandHeader';
import { apiJson } from '../utils/api';

export default function GuardianAuthPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('login');

  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [signupUsername, setSignupUsername] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupLoading, setSignupLoading] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    document.title = 'NeuroSense - Guardian Portal';
    apiJson('/auth/status?role=guardian')
      .then(({ ok, data }) => {
        if (ok && data.authenticated) navigate('/guardian/people', { replace: true });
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
      const { ok, data } = await apiJson('/auth/guardian/login', {
        method: 'POST',
        body: JSON.stringify({ username, password: loginPassword }),
      });
      if (ok && data.success) {
        setSuccess('Login successful! Redirecting to Guardian Dashboard...');
        setTimeout(() => navigate('/guardian/people'), 600);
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

    const fn = fullName.trim();
    const em = email.trim();
    const ph = phone.trim();
    const un = signupUsername.trim();

    if (!fn || !em || !ph || !un || !signupPassword) {
      setError('Please fill in all fields');
      return;
    }
    if (un.length < 3 || un.length > 50) {
      setError('Username must be 3-50 characters');
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(un)) {
      setError('Username can only contain letters, numbers, and underscores');
      return;
    }
    if (signupPassword.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setSignupLoading(true);
    try {
      const { ok, data } = await apiJson('/auth/guardian/signup', {
        method: 'POST',
        body: JSON.stringify({
          username: un,
          password: signupPassword,
          full_name: fn,
          email: em,
          phone: ph,
        }),
      });
      if (ok && data.success) {
        setSuccess('Guardian account created! Redirecting...');
        setTimeout(() => navigate('/guardian/people'), 600);
      } else {
        setError(data.detail || 'Registration failed');
        setSignupLoading(false);
      }
    } catch {
      setError('Cannot reach server. Is it running?');
      setSignupLoading(false);
    }
  }

  return (
    <div className="bg-shell centered">
      <div className="auth-wrapper guardian">
        <BrandHeader
          title="NeuroSense Guardian"
          subtitle="Elderly Care Monitoring Module"
        />

        <div className="auth-card">
          <div className="tabs">
            <button
              type="button"
              className={`tab ${tab === 'login' ? 'active' : ''}`}
              onClick={() => switchTab('login')}
            >
              Guardian Login
            </button>
            <button
              type="button"
              className={`tab ${tab === 'signup' ? 'active' : ''}`}
              onClick={() => switchTab('signup')}
            >
              Register Guardian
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
                  placeholder="Enter guardian username"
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
                  placeholder="Enter password"
                  autoComplete="current-password"
                  required
                />
              </div>
              <button type="submit" className="btn-submit" disabled={loginLoading}>
                {loginLoading ? 'Logging in...' : 'Log In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup}>
              <div className="form-group">
                <label>Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                />
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </div>
              <div className="form-group">
                <label>Phone Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter contact number"
                  required
                />
              </div>
              <div className="form-group">
                <label>Username</label>
                <input
                  type="text"
                  value={signupUsername}
                  onChange={(e) => setSignupUsername(e.target.value)}
                  placeholder="3-50 characters"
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
                  placeholder="Min 6 characters"
                  autoComplete="new-password"
                  required
                />
              </div>
              <button type="submit" className="btn-submit" disabled={signupLoading}>
                {signupLoading ? 'Registering...' : 'Create Guardian Account'}
              </button>
            </form>
          )}
        </div>

        <div className="footer-note">
          Are you an Elderly BCI User? <Link to="/login">Go to User Portal</Link>
        </div>
      </div>
    </div>
  );
}
