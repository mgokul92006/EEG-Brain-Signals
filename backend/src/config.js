const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const ROOT_DIR = path.resolve(__dirname, '../..');
const FRONTEND_DIST_DIR = path.join(ROOT_DIR, 'frontend', 'dist');
const FRONTEND_STATIC_DIR = path.join(FRONTEND_DIST_DIR, 'static');
const FRONTEND_INDEX_HTML = path.join(FRONTEND_DIST_DIR, 'index.html');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const SW_JS_PATH = path.join(ROOT_DIR, 'sw.js');

module.exports = {
  APP_VERSION: '2.1.0',
  ROOT_DIR,
  FRONTEND_DIST_DIR,
  FRONTEND_STATIC_DIR,
  FRONTEND_INDEX_HTML,
  ASSETS_DIR,
  SW_JS_PATH,

  SERVER_HOST: process.env.SERVER_HOST || '127.0.0.1',
  SERVER_PORT: parseInt(process.env.SERVER_PORT || '8000', 10),
  AI_SERVICE_URL: process.env.AI_SERVICE_URL || 'http://127.0.0.1:8002',

  MYSQL_HOST: process.env.MYSQL_HOST || 'localhost',
  MYSQL_PORT: parseInt(process.env.MYSQL_PORT || '3306', 10),
  MYSQL_USER: process.env.MYSQL_USER || 'root',
  MYSQL_PASSWORD: process.env.MYSQL_PASSWORD || '',
  MYSQL_DATABASE: process.env.MYSQL_DATABASE || 'neurosense',

  SESSION_TTL_HOURS: parseInt(process.env.SESSION_TTL_HOURS || '1', 10),
  MAX_SESSIONS: 100,
  COOKIE_SECURE: String(process.env.COOKIE_SECURE || 'false').toLowerCase() === 'true',

  CORS_ORIGINS: (process.env.CORS_ORIGINS || 'http://localhost:8000').split(',').map((s) => s.trim()),

  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW || '60', 10) * 1000,
  RATE_LIMIT_MAX: parseInt(process.env.RATE_LIMIT_MAX || '5', 10),
  RATE_LIMIT_CLEANUP_MS: parseInt(process.env.RATE_LIMIT_CLEANUP_INTERVAL || '300', 10) * 1000,

  SAMPLING_RATE: 256,
  MAX_HISTORY: 10,
  MIN_SAMPLE_VALUE: 0,
  MAX_SAMPLE_VALUE: 4095,
  MAX_BATCH_SIZE: 1024,
  VALID_LABELS: new Set(['Relaxed', 'Focused', 'Positive', 'Negative', 'Calm', 'Stressed', 'unknown']),
  USERNAME_REGEX: /^[a-zA-Z0-9_]{3,20}$/,
  GUARDIAN_USERNAME_REGEX: /^[a-zA-Z0-9_]{3,50}$/,
  MAX_PASSWORD_LENGTH: 128,

  ALERT_ABNORMAL_EMOTIONS: new Set(['Negative', 'Stressed']),
  SUSTAINED_THRESHOLD: 5,
  ALERT_COOLDOWN_SECONDS: 300,

  OLLAMA_HOST: process.env.OLLAMA_HOST || 'http://localhost:11434',
  GROQ_API_KEY: process.env.GROQ_API_KEY || '',

  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || '',
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || '',
  VAPID_CLAIMS_EMAIL: process.env.VAPID_CLAIMS_EMAIL || 'mailto:admin@neurosense.local',
};
