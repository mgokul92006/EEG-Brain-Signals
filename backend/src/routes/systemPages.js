const express = require('express');
const config = require('../config');
const { checkDb, getPool } = require('../db');
const {
  state,
  sessions,
  getSessionData,
  cleanupExpiredSessions,
} = require('../state');
const { requireUserSession } = require('../middleware/auth');
const { getAiHealth } = require('../services/aiClient');

const router = express.Router();

// ── Health & Config ──────────────────────────────────────────────
router.get('/healthz', (req, res) => {
  return res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

router.get('/health', async (req, res) => {
  cleanupExpiredSessions();
  const [dbOk, aiHealth] = await Promise.all([checkDb(), getAiHealth()]);
  const dataAge = state.latestDataTimestamp
    ? Math.round((Date.now() / 1000 - state.latestDataTimestamp) * 10) / 10
    : null;
  const uptimeSeconds = Math.round((Date.now() - state.serverStartedAt) / 1000);

  return res.json({
    status: dbOk ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    checks: {
      database: dbOk,
      model: Boolean(aiHealth.model_loaded),
      ai_service: aiHealth.status === 'ok',
      sessions: sessions.size,
      uptime_seconds: uptimeSeconds,
      data_age_seconds: dataAge,
    },
  });
});

router.get('/admin/config', requireUserSession, (req, res) => {
  return res.json({
    version: config.APP_VERSION,
    session_ttl_hours: config.SESSION_TTL_HOURS,
    rate_limit: {
      window_seconds: config.RATE_LIMIT_WINDOW_MS / 1000,
      max_requests: config.RATE_LIMIT_MAX,
    },
    cors_origins: config.CORS_ORIGINS,
    cookie_secure: config.COOKIE_SECURE,
    mysql_connected: getPool() !== null,
    ai_service_url: config.AI_SERVICE_URL,
    ollama_host: config.OLLAMA_HOST,
    groq_configured: Boolean(config.GROQ_API_KEY),
    sampling_rate: config.SAMPLING_RATE,
    max_batch_size: config.MAX_BATCH_SIZE,
    valid_labels: Array.from(config.VALID_LABELS).filter((l) => l !== 'unknown').sort(),
    assistant_provider: state.assistantProvider,
  });
});

router.get('/vapid-key.js', (req, res) => {
  res.type('application/javascript');
  return res.send(`self.VAPID_PUBLIC_KEY='${config.VAPID_PUBLIC_KEY || ''}';`);
});

// ── React Page Routes (with server-side auth redirects) ──────────
function sendReactApp(res) {
  return res.sendFile(config.FRONTEND_INDEX_HTML);
}

router.get('/', (req, res) => {
  const userSess = getSessionData(req.cookies?.session_token);
  if (userSess && userSess.account_type === 'user') return res.redirect(302, '/devices');

  const guardianSess = getSessionData(req.cookies?.session_token_guardian);
  if (guardianSess && guardianSess.account_type === 'guardian') {
    return res.redirect(302, '/guardian/people');
  }
  return res.redirect(302, '/login');
});

router.get('/login', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token);
  if (sess && sess.account_type === 'user') return res.redirect(302, '/devices');
  return sendReactApp(res);
});

router.get('/devices', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token);
  if (!sess || sess.account_type !== 'user') return res.redirect(302, '/login');
  return sendReactApp(res);
});

router.get('/dashboard', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token);
  if (!sess || sess.account_type !== 'user') return res.redirect(302, '/login');
  return sendReactApp(res);
});

router.get('/calibrate', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token);
  if (!sess || sess.account_type !== 'user') return res.redirect(302, '/login');
  return sendReactApp(res);
});

router.get('/guardian/login', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token_guardian);
  if (sess && sess.account_type === 'guardian') return res.redirect(302, '/guardian/people');
  return sendReactApp(res);
});

router.get('/guardian/people', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token_guardian);
  if (!sess || sess.account_type !== 'guardian') return res.redirect(302, '/guardian/login');
  return sendReactApp(res);
});

router.get('/guardian/person', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token_guardian);
  if (!sess || sess.account_type !== 'guardian') return res.redirect(302, '/guardian/login');
  return sendReactApp(res);
});

router.get('/guardian/dashboard', (req, res) => {
  const sess = getSessionData(req.cookies?.session_token_guardian);
  if (!sess || sess.account_type !== 'guardian') return res.redirect(302, '/guardian/login');
  if (!req.query.user_id) return res.redirect(302, '/guardian/people');
  return sendReactApp(res);
});

module.exports = router;
