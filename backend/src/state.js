const crypto = require('crypto');
const config = require('./config');

const sessions = new Map();
const rateLimitStore = new Map();
const deviceEegData = new Map();
const deviceTimestamps = new Map();
const deviceNegativeConsecutive = new Map();
const alertCooldownStore = new Map();

const state = {
  currentLabel: 'unknown',
  recentHistory: [],
  latestDataTimestamp: 0,
  serverStartedAt: Date.now(),
  assistantProvider: 'groq',
  latestData: {
    samples: [],
    features: {
      alpha: 0,
      beta: 0,
      theta: 0,
      delta: 0,
      gamma: 0,
      variance: 0,
      signal_quality: 0,
    },
    emotion: 'unknown',
    confidence: 0,
    quality: {
      quality: 'bad',
      std: 0,
      clipping: 0,
      noise_50hz: 0,
      issues: [],
      score: 0,
    },
    label: 'unknown',
    calibration_samples: {
      Relaxed: 0,
      Focused: 0,
      Positive: 0,
      Negative: 0,
      Calm: 0,
      Stressed: 0,
      unknown: 0,
    },
    history: [],
  },
};

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',')[0].trim();
  const realIp = req.headers['x-real-ip'];
  if (realIp) return String(realIp).trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const cutoff = now - config.RATE_LIMIT_WINDOW_MS;
  const timestamps = (rateLimitStore.get(ip) || []).filter((t) => t > cutoff);
  if (timestamps.length >= config.RATE_LIMIT_MAX) {
    rateLimitStore.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitStore.set(ip, timestamps);
  return true;
}

function cleanupRateLimitStore() {
  const cutoff = Date.now() - config.RATE_LIMIT_WINDOW_MS;
  for (const [ip, timestamps] of rateLimitStore.entries()) {
    if (!timestamps.length || timestamps[timestamps.length - 1] < cutoff) {
      rateLimitStore.delete(ip);
    }
  }
}

function createSession({
  method = 'login',
  accountType = 'user',
  accountId = null,
  username = null,
  userId = null,
}) {
  if (sessions.size >= config.MAX_SESSIONS) {
    let oldestToken = null;
    let oldestTime = Infinity;
    for (const [tok, sess] of sessions.entries()) {
      if (sess.createdAtMs < oldestTime) {
        oldestTime = sess.createdAtMs;
        oldestToken = tok;
      }
    }
    if (oldestToken) sessions.delete(oldestToken);
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const now = Date.now();
  sessions.set(token, {
    authenticated: true,
    method,
    account_type: accountType,
    account_id: accountId,
    username,
    user_id: userId,
    createdAtMs: now,
    expiresAtMs: now + config.SESSION_TTL_HOURS * 3600 * 1000,
  });
  return token;
}

function isAuthenticated(token) {
  if (!token) return false;
  const session = sessions.get(token);
  if (!session || !session.authenticated) return false;
  if (session.expiresAtMs < Date.now()) {
    sessions.delete(token);
    return false;
  }
  return true;
}

function getSessionData(token) {
  if (!isAuthenticated(token)) return null;
  return sessions.get(token) || null;
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [token, sess] of sessions.entries()) {
    if (sess.expiresAtMs < now) {
      sessions.delete(token);
    }
  }
}

function setSessionCookie(res, cookieName, token) {
  res.cookie(cookieName, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    secure: config.COOKIE_SECURE,
    maxAge: config.SESSION_TTL_HOURS * 3600 * 1000,
  });
}

function clearSessionCookies(res) {
  const opts = {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    secure: config.COOKIE_SECURE,
  };
  res.clearCookie('session_token', opts);
  res.clearCookie('session_token_guardian', opts);
}

module.exports = {
  sessions,
  rateLimitStore,
  deviceEegData,
  deviceTimestamps,
  deviceNegativeConsecutive,
  alertCooldownStore,
  state,
  getClientIp,
  checkRateLimit,
  cleanupRateLimitStore,
  createSession,
  isAuthenticated,
  getSessionData,
  cleanupExpiredSessions,
  setSessionCookie,
  clearSessionCookies,
};
