const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const config = require('../config');
const { getPool } = require('../db');
const {
  createSession,
  isAuthenticated,
  getSessionData,
  sessions,
  setSessionCookie,
  clearSessionCookies,
} = require('../state');
const { enforceRateLimit } = require('../middleware/auth');

const router = express.Router();

router.post('/auth/signup', enforceRateLimit, async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!username || username.length < 3 || username.length > 20) {
    return res.status(400).json({ detail: 'Username must be 3-20 characters' });
  }
  if (!config.USERNAME_REGEX.test(username)) {
    return res.status(400).json({ detail: 'Username can only contain letters, numbers, and underscores' });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ detail: 'Password must be at least 6 characters' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ detail: 'Password must be at most 72 bytes (bcrypt limit)' });
  }
  if (password.length > config.MAX_PASSWORD_LENGTH) {
    return res.status(400).json({ detail: `Password must be at most ${config.MAX_PASSWORD_LENGTH} characters` });
  }

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  const passwordHash = await bcrypt.hash(password, 12);
  let userId = '';
  let rowId = null;

  try {
    while (true) {
      userId = `USR-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const [existing] = await pool.query('SELECT id FROM users WHERE user_id = ?', [userId]);
      if (existing.length === 0) break;
    }

    const [result] = await pool.query(
      'INSERT INTO users (user_id, username, password_hash) VALUES (?, ?, ?)',
      [userId, username, passwordHash]
    );
    rowId = result.insertId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ detail: 'Username already exists' });
    }
    console.error('Signup error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }

  const token = createSession({
    method: 'signup',
    accountType: 'user',
    accountId: rowId,
    username,
    userId,
  });
  setSessionCookie(res, 'session_token', token);
  return res.json({ success: true });
});

router.post('/auth/login', enforceRateLimit, async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    return res.status(400).json({ detail: 'Username and password required' });
  }

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [rows] = await pool.query(
      'SELECT id, user_id, password_hash FROM users WHERE username = ?',
      [username]
    );
    const row = rows[0];
    const passwordSlice = Buffer.from(password, 'utf8').subarray(0, 72).toString('utf8');
    const valid = row ? await bcrypt.compare(passwordSlice, row.password_hash) : false;

    if (!row || !valid) {
      return res.status(401).json({ detail: 'Invalid username or password' });
    }

    const token = createSession({
      method: 'login',
      accountType: 'user',
      accountId: row.id,
      username,
      userId: row.user_id,
    });
    setSessionCookie(res, 'session_token', token);
    return res.json({ success: true });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

router.get('/auth/status', (req, res) => {
  const role = req.query.role;
  let token = null;
  if (role === 'guardian') {
    token = req.cookies?.session_token_guardian;
  } else if (role === 'user') {
    token = req.cookies?.session_token;
  } else {
    token = req.cookies?.session_token || req.cookies?.session_token_guardian;
  }
  return res.json({ authenticated: isAuthenticated(token) });
});

router.post('/auth/logout', (req, res) => {
  const token = req.cookies?.session_token;
  if (token && sessions.has(token)) sessions.delete(token);

  const guardianToken = req.cookies?.session_token_guardian;
  if (guardianToken && sessions.has(guardianToken)) sessions.delete(guardianToken);

  clearSessionCookies(res);
  return res.json({ status: 'logged out' });
});

router.get('/auth/me', (req, res) => {
  const role = req.query.role;
  let token = null;
  if (role === 'guardian') {
    token = req.cookies?.session_token_guardian;
  } else if (role === 'user') {
    token = req.cookies?.session_token;
  } else {
    token = req.cookies?.session_token || req.cookies?.session_token_guardian;
  }

  const sessionData = getSessionData(token);
  if (!sessionData) {
    return res.status(401).json({ detail: 'Not authenticated' });
  }

  return res.json({
    authenticated: true,
    username: sessionData.username,
    user_id: sessionData.user_id,
    account_type: sessionData.account_type,
    account_id: sessionData.account_id,
  });
});

router.post('/auth/guardian/signup', enforceRateLimit, async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');
  const fullName = String(req.body?.full_name || '').trim();
  const email = String(req.body?.email || '').trim();
  const phone = String(req.body?.phone || '').trim();

  if (!username || username.length < 3 || username.length > 50) {
    return res.status(400).json({ detail: 'Username must be 3-50 characters' });
  }
  if (!config.GUARDIAN_USERNAME_REGEX.test(username)) {
    return res.status(400).json({ detail: 'Username can only contain letters, numbers, and underscores' });
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ detail: 'Password must be at least 6 characters' });
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ detail: 'Password must be at most 72 bytes (bcrypt limit)' });
  }
  if (password.length > config.MAX_PASSWORD_LENGTH) {
    return res.status(400).json({ detail: `Password must be at most ${config.MAX_PASSWORD_LENGTH} characters` });
  }
  if (!fullName || !email || !phone) {
    return res.status(400).json({ detail: 'All personal details are required' });
  }

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  const passwordHash = await bcrypt.hash(password, 12);
  let guardianId = null;

  try {
    const [result] = await pool.query(
      'INSERT INTO guardians (username, password_hash, full_name, email, phone) VALUES (?, ?, ?, ?, ?)',
      [username, passwordHash, fullName, email, phone]
    );
    guardianId = result.insertId;
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ detail: 'Username already exists' });
    }
    console.error('Guardian signup error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }

  const token = createSession({
    method: 'signup',
    accountType: 'guardian',
    accountId: guardianId,
    username,
  });
  setSessionCookie(res, 'session_token_guardian', token);
  return res.json({ success: true });
});

router.post('/auth/guardian/login', enforceRateLimit, async (req, res) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!username || !password) {
    return res.status(400).json({ detail: 'Username and password required' });
  }

  const pool = getPool();
  if (!pool) return res.status(500).json({ detail: 'Database not available' });

  try {
    const [rows] = await pool.query(
      'SELECT id, password_hash FROM guardians WHERE username = ?',
      [username]
    );
    const row = rows[0];
    const passwordSlice = Buffer.from(password, 'utf8').subarray(0, 72).toString('utf8');
    const valid = row ? await bcrypt.compare(passwordSlice, row.password_hash) : false;

    if (!row || !valid) {
      return res.status(401).json({ detail: 'Invalid username or password' });
    }

    const token = createSession({
      method: 'login',
      accountType: 'guardian',
      accountId: row.id,
      username,
    });
    setSessionCookie(res, 'session_token_guardian', token);
    return res.json({ success: true });
  } catch (err) {
    console.error('Guardian login error:', err);
    return res.status(500).json({ detail: 'Database error' });
  }
});

module.exports = router;
