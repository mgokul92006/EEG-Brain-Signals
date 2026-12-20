# NeuroSense EEG

Brain-computer interface with real-time emotion recognition, MySQL authentication, AI wellness assistant, guardian monitoring, and device management system.

## Architecture

- **Frontend** — React 19 + React Router SPA (built with Webpack + Babel to `frontend/dist/`)
- **Application Backend** — Node.js + Express.js (`backend/server.js`) handling auth, sessions, MySQL CRUD, device management, guardian alerts/Web Push, LLM assistant, and serving the React app
- **AI & Signal Processing Service** — Python FastAPI microservice (`ai_service.py`) handling SciPy bandpass/Welch DSP, signal quality checks, `.pkl` ML inference, `train.py` training, and Piper TTS
- **Database** — MySQL (`init_db.sql`)
- **Firmware** — ESP32 + BioAmp EXG Pill (`firmware/`)

## Features

- **Live EEG Processing** — Real-time band power extraction (alpha, beta, theta, delta, gamma)
- **Emotion Recognition** — ML-powered classification (Relaxed, Focused, Positive, Negative, Calm, Stressed)
- **Web Calibration** — Tiered recording modes with quality feedback
- **MySQL Authentication** — Secure signup/login with bcrypt password hashing
- **Device Management** — Register ESP32 devices by serial ID, multiple devices per user
- **Guardian System** — Elderly care monitoring with live EEG viewing, alerts, and Web Push notifications
- **Voice Assistant** — Ollama (local) or Groq (cloud) LLM with TTS / Web Speech support
- **Security** — Rate limiting, CORS, `HttpOnly` `SameSite=Strict` cookies, security headers

## Quick Start

### Prerequisites

- Node.js 20+ (tested with v24)
- Python 3.11+
- MySQL Server 8.0 (on port 3306)
- Ollama (optional, for local LLM)

### Setup

```bash
# 1. Create database
# Run init_db.sql in MySQL Workbench or MySQL CLI:
# mysql -u root -p < init_db.sql

# 2. Setup Python AI service environment
python -m venv venv
venv\Scripts\activate  # Windows
pip install -r requirements.txt

# 3. Install Express backend dependencies
cd backend
npm install
cd ..

# 4. Build React frontend
cd frontend
npm install
npm run build
cd ..

# 5. Configure environment
copy .env.example .env
# Edit .env with your settings (MySQL, SERVER_PORT, AI_SERVICE_URL, etc.)

# 6. Run both backend services (in separate terminals)
python ai_service.py        # Starts Python AI service on http://127.0.0.1:8002
node backend/server.js      # Starts Express server on http://127.0.0.1:8001 (or SERVER_PORT)
```

Open `http://127.0.0.1:8001` (or your configured `SERVER_PORT`) in your browser.

## Project Structure

```
EEG-Brain-Signals-main/
├── backend/                   # Node.js + Express.js application backend
│   ├── server.js              # Express entry point, middleware, static serving
│   ├── package.json
│   └── src/
│       ├── config.js          # Environment & app constants
│       ├── db.js              # mysql2/promise connection pool
│       ├── state.js           # In-memory sessions, rate limit & live EEG cache
│       ├── middleware/        # Auth & rate-limit guards
│       ├── services/          # Python AI HTTP client & guardian alerts/push
│       └── routes/            # Auth, devices, guardian, EEG, assistant & page routes
├── frontend/                  # React + React Router SPA (Webpack + Babel)
│   ├── public/index.html
│   ├── dist/                  # Production bundle served by Express
│   └── src/
│       ├── pages/             # Auth, Devices, Dashboard, Calibrate, Guardian pages
│       ├── components/        # WaveformCanvas, BandPowers, Assistant, Bells, etc.
│       ├── styles/            # global.css
│       └── utils/             # API fetch helpers & emotion/band constants
├── ai_service.py              # Python AI/DSP microservice (SciPy + .pkl inference + TTS)
├── train.py                   # ML training pipeline (RF, Gradient Boosting, XGBoost)
├── sw.js                      # Service worker for Web Push guardian alerts
├── assets/                    # Logos & assistant icon
├── requirements.txt           # Python dependencies for AI service & training
├── init_db.sql                # MySQL schema + user creation
├── .env.example               # Environment variable template
├── .gitignore
├── data/                      # EEG calibration data (CSV)
├── models/                    # Trained ML models (PKL) & metadata
├── firmware/                  # ESP32 EEG firmware
└── reports/                   # Code review & audit reports
```

## API Endpoints

### Authentication
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/signup` | No | Create user account |
| POST | `/auth/login` | No | Login |
| POST | `/auth/logout` | Yes | Logout |
| GET | `/auth/status` | No | Check auth state (?role=user\|guardian) |
| GET | `/auth/me` | Yes | Get current user info (?role=user\|guardian) |
| POST | `/auth/guardian/signup` | No | Create guardian account |
| POST | `/auth/guardian/login` | No | Guardian login |

### Guardian Connection
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/guardian/search_user` | Guardian | Search user by ID/username |
| GET | `/api/guardian/connected_users` | Guardian | List connected users |
| POST | `/api/guardian/send_request` | Guardian | Send connection request |
| GET | `/api/guardian/user_data` | Guardian | Get user's live EEG data |
| GET | `/api/user/requests` | User | List pending guardian requests |
| GET | `/api/user/connected_guardians` | User | List connected guardians |
| POST | `/api/user/accept_request` | User | Accept guardian request |
| POST | `/api/user/reject_request` | User | Reject guardian request |

### EEG Data
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/data` | Device | Submit EEG samples (device_id required) |
| GET | `/latest` | Yes | Get latest prediction (?device_id=X) |
| POST | `/set_label/{emotion}` | Yes | Set calibration label |
| GET | `/status` | Yes | Get sample counts |

### Device Management
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/device/register` | User | Bind device to account |
| GET | `/api/device/list` | User | List user's devices |
| POST | `/api/device/rename` | User | Rename a device |
| POST | `/api/device/unbind` | User | Unbind device from account |

### Training
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/train` | Yes | Train ML model |

### Voice Assistant
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/assistant/chat` | Yes | Chat with assistant |
| GET | `/assistant/settings` | Yes | Get provider |
| POST | `/assistant/settings` | Yes | Set provider |
| POST | `/assistant/tts` | Yes | Text-to-speech |

### System
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | No | Readiness probe |
| GET | `/healthz` | No | Liveness probe |
| GET | `/model/info` | No | Model metadata |
| GET | `/admin/config` | Yes | Server configuration |

## Configuration

Environment variables (set in `.env`):

| Variable | Default | Description |
|----------|---------|-------------|
| `MYSQL_HOST` | localhost | MySQL host |
| `MYSQL_PORT` | 3306 | MySQL port |
| `MYSQL_USER` | neurosense | MySQL user |
| `MYSQL_PASSWORD` | neurosense_password | MySQL password |
| `MYSQL_DATABASE` | neurosense | Database name |
| `SESSION_TTL_HOURS` | 1 | Session expiry |
| `CORS_ORIGINS` | http://localhost:8000 | Allowed origins |
| `COOKIE_SECURE` | false | Secure cookies (HTTPS) |
| `LOG_LEVEL` | INFO | Logging level |
| `RATE_LIMIT_WINDOW` | 60 | Rate limit window (sec) |
| `RATE_LIMIT_MAX` | 5 | Max requests per window |
| `SERVER_HOST` | 127.0.0.1 | Express bind address |
| `SERVER_PORT` | 8000 | Express server port (set to `8001` in local `.env`) |
| `AI_SERVICE_HOST` | 127.0.0.1 | Python AI service bind address |
| `AI_SERVICE_PORT` | 8002 | Python AI service port |
| `AI_SERVICE_URL` | http://127.0.0.1:8002 | Internal Python AI service URL used by Express |
| `OLLAMA_HOST` | http://localhost:11434 | Ollama URL |
| `OLLAMA_MODEL` | llama3.2:3b | Ollama model name (auto-falls back to installed model if missing) |
| `GROQ_API_KEY` | (empty) | Groq API key |
| `VAPID_PRIVATE_KEY` | (empty) | VAPID private key for Web Push |
| `VAPID_PUBLIC_KEY` | (empty) | VAPID public key for Web Push |

## Security

- Session cookies: `HttpOnly`, `SameSite=Strict`, optional `Secure`
- Rate limiting on auth and assistant endpoints
- Security headers: `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`
- bcrypt password hashing with per-request salting
- Model file permission checks before loading
- Input sanitization on assistant context
- Global exception handler (no stack trace leaks)

## License

MIT
