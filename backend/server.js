const fs = require('fs');
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const config = require('./src/config');
const { initPool, checkDb, closePool } = require('./src/db');
const {
  alertCooldownStore,
  cleanupExpiredSessions,
  cleanupRateLimitStore,
} = require('./src/state');

const authRoutes = require('./src/routes/auth');
const deviceRoutes = require('./src/routes/devices');
const guardianRoutes = require('./src/routes/guardian');
const eegRoutes = require('./src/routes/eeg');
const assistantRoutes = require('./src/routes/assistant');
const systemPageRoutes = require('./src/routes/systemPages');

const app = express();

// Security Headers Middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'"
  );
  if (config.COOKIE_SECURE) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(
  cors({
    origin: config.CORS_ORIGINS,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type'],
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Static files & Service Worker
if (fs.existsSync(config.ASSETS_DIR)) {
  app.use('/assets', express.static(config.ASSETS_DIR));
}
if (fs.existsSync(config.FRONTEND_STATIC_DIR)) {
  app.use('/static', express.static(config.FRONTEND_STATIC_DIR));
}
app.get('/sw.js', (req, res) => {
  res.type('application/javascript');
  return res.sendFile(config.SW_JS_PATH);
});

// Routes
app.use(systemPageRoutes);
app.use(authRoutes);
app.use(deviceRoutes);
app.use(guardianRoutes);
app.use(eegRoutes);
app.use(assistantRoutes);

// 404 fallback
app.use((req, res) => {
  return res.status(404).json({ detail: 'Not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ detail: 'Invalid request body' });
  }
  console.error('Unhandled error:', err);
  return res.status(500).json({
    error: { code: 'INTERNAL', message: 'An internal error occurred' },
  });
});

async function start() {
  initPool();
  const dbOk = await checkDb();
  if (dbOk) {
    console.log('[INFO] MySQL connection pool ready');
  } else {
    console.warn('[WARN] MySQL connection failed — auth/device routes require MySQL');
  }

  const cleanupTimer = setInterval(() => {
    cleanupExpiredSessions();
    cleanupRateLimitStore();
    const nowSec = Date.now() / 1000;
    for (const [k, ts] of alertCooldownStore.entries()) {
      if (nowSec - ts > config.ALERT_COOLDOWN_SECONDS * 2) {
        alertCooldownStore.delete(k);
      }
    }
  }, config.RATE_LIMIT_CLEANUP_MS);

  const server = app.listen(config.SERVER_PORT, config.SERVER_HOST, () => {
    console.log(
      `[INFO] NeuroSense Express server running on http://${config.SERVER_HOST}:${config.SERVER_PORT}`
    );
    console.log(`[INFO] Connected to Python AI service at ${config.AI_SERVICE_URL}`);
  });

  const shutdown = async () => {
    clearInterval(cleanupTimer);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
