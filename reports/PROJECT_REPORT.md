# NeuroSense EEG — Project Report

**Date:** 2026-06-17
**Version:** 3.0.0
**Overall Score:** 9/10

---

## Executive Summary

NeuroSense is a full-stack brain-computer interface with real-time EEG emotion recognition, MySQL authentication, an AI wellness voice assistant, and a guardian monitoring system for elderly care. The project has undergone comprehensive security hardening, observability improvements, and code quality fixes across 4 review cycles.

**Current State:** Production-ready for local/personal use.

---

## Project Statistics

| Metric | Value |
|--------|-------|
| Total files | 14 |
| Total lines of code | ~7,700 |
| API endpoints | 34 |
| JavaScript functions | 35 |
| CSS rules | ~180 |
| Python functions/classes | 30 |
| Security measures | 14 |
| Configuration options | 16 |
| Database tables | 4 |

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Application Backend | Node.js + Express.js (`backend/server.js`) |
| AI / DSP Microservice | Python 3.11+ FastAPI (`ai_service.py`) |
| Database | MySQL 8.0 via `mysql2/promise` |
| Auth | `bcryptjs` + `HttpOnly` session cookies |
| ML/DSP | NumPy, SciPy, scikit-learn, XGBoost, Joblib |
| LLM | Ollama (local) + Groq (cloud) |
| TTS | Piper TTS + Web Speech API |
| Frontend | React 19 + React Router (Webpack + Babel), Canvas API, Service Worker |
| Hardware | ESP32 + BioAmp EXG Pill (256Hz) |

---

## File Inventory

| File / Folder | Purpose |
|---------------|---------|
| `backend/server.js` & `backend/src/` | Node.js + Express.js backend — auth, devices, guardian, alerts/push, assistant, EEG routing, static serving |
| `ai_service.py` | Python AI/DSP microservice — signal quality, Butterworth + Welch PSD, `.pkl` prediction, TTS |
| `train.py` | ML training pipeline (Random Forest, Gradient Boosting, XGBoost) |
| `frontend/src/` | React 19 + React Router SPA (8 pages + shared telemetry/waveform/assistant/bell components) |
| `sw.js` | Service Worker for Guardian Web Push notifications |
| `requirements.txt` | Python dependencies |
| `.env` / `.env.example` | Environment configuration & template |
| `.gitignore` | Git exclusions |
| `init_db.sql` | MySQL schema (7 tables) |
| `README.md` | Project documentation |
| `workflow.md` | Data flow walkthrough |

---

## API Endpoints (34)

### Authentication (7)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/auth/signup` | No | Create user account |
| POST | `/auth/login` | No | Login |
| GET | `/auth/status` | No | Check auth state (?role=user\|guardian) |
| GET | `/auth/me` | Yes | Get current user info |
| POST | `/auth/logout` | Yes | Logout |
| POST | `/auth/guardian/signup` | No | Create guardian account |
| POST | `/auth/guardian/login` | No | Guardian login |

### Guardian Connection (8)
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

### Pages (6)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/login` | No | Auth page |
| GET | `/dashboard` | Yes | Dashboard |
| GET | `/calibrate` | Yes | Calibration |
| GET | `/guardian/login` | No | Guardian auth page |
| GET | `/guardian/dashboard` | Yes | Guardian dashboard |
| GET | `/` | No | Root redirect |

### EEG Data (4)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/data` | Yes | Submit EEG samples |
| GET | `/latest` | Yes | Get latest prediction |
| POST | `/set_label/{emotion}` | Yes | Set calibration label |
| GET | `/status` | Yes | Get sample counts |

### ML (1)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/train` | Yes | Train model |

### Voice Assistant (4)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/assistant/chat` | Yes | Chat with assistant |
| GET | `/assistant/settings` | Yes | Get provider |
| POST | `/assistant/settings` | Yes | Set provider |
| POST | `/assistant/tts` | Yes | Text-to-speech |

### System (4)
| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/healthz` | No | Liveness probe |
| GET | `/health` | No | Readiness probe |
| GET | `/model/info` | No | Model metadata |
| GET | `/admin/config` | Yes | Server config |

---

## Security Assessment — 8/10

| Measure | Status |
|---------|--------|
| bcrypt password hashing | Implemented |
| Session tokens (TTL, max sessions) | Implemented |
| Rate limiting (per-IP, configurable) | Implemented |
| CORS (configurable origins) | Implemented |
| Security headers (5 headers) | Implemented |
| Input validation (Pydantic, regex) | Implemented |
| SQL injection prevention | Implemented |
| XSS prevention (textContent) | Implemented |
| Model file permission checks | Implemented |
| Global exception handler | Implemented |
| Secure cookies (HttpOnly, SameSite) | Implemented |
| `.env` in `.gitignore` | Implemented |
| Database least-privilege user | Implemented |

---

## Code Quality Assessment — 9/10

| Metric | Assessment |
|--------|------------|
| Code organization | Clean separation of concerns |
| Error handling | Comprehensive try/except with logging |
| Logging | Structured, configurable level |
| Configuration | All tunables via env vars |
| Documentation | README + workflow.md |
| Input validation | Pydantic + regex + range checks |
| Dead code | None found |
| Type hints | Present on key functions |

---

## Configuration Options (16)

| Variable | Default | Description |
|----------|---------|-------------|
| `MYSQL_HOST` | localhost | MySQL host |
| `MYSQL_PORT` | 3306 | MySQL port |
| `MYSQL_USER` | neurosense | MySQL user |
| `MYSQL_PASSWORD` | neurosense_password | MySQL password |
| `MYSQL_DATABASE` | neurosense | Database name |
| `SESSION_TTL_HOURS` | 1 | Session expiry |
| `CORS_ORIGINS` | http://localhost:8000 | Allowed origins |
| `COOKIE_SECURE` | false | Secure cookies |
| `LOG_LEVEL` | INFO | Logging level |
| `RATE_LIMIT_WINDOW` | 60 | Rate limit window |
| `RATE_LIMIT_MAX` | 5 | Max requests/window |
| `RATE_LIMIT_CLEANUP_INTERVAL` | 300 | Cleanup interval |
| `SERVER_HOST` | 127.0.0.1 | Bind address |
| `SERVER_PORT` | 8000 | Server port |
| `OLLAMA_HOST` | http://localhost:11434 | Ollama URL |
| `GROQ_API_KEY` | (empty) | Groq API key |

---

## Features Implemented

1. Real-time EEG processing (256Hz, 5-band extraction)
2. Signal quality analysis (flat, clipping, noise, artifacts)
3. Emotion recognition (RF, GB, XGBoost auto-select)
4. Web calibration (tiered modes, quality feedback)
5. MySQL authentication (bcrypt, sessions, rate limiting)
6. Guardian system (elderly care monitoring, live EEG viewing)
7. Voice assistant (Ollama/Groq, TTS, voice input)
8. Security (headers, CORS, cookies, permissions)
9. Health monitoring (liveness + readiness probes)

---

## Architecture

```
ESP32 (EEG 256Hz) → HTTP POST /data → Express.js Backend (8001)
                                           │
              ┌────────────────────────────┼────────────────────────────┐
              │                            │                            │
     Python AI Service (8002)         Auth & Devices              Guardian & Push
     Quality · DSP · .pkl ML       MySQL + bcryptjs + Cookies     Alerts + web-push
              │                            │                            │
              └────────────────────────────┼────────────────────────────┘
                                           │
                        ┌──────────────────┼──────────────────┐
                        │                  │                  │
                 React Dashboard    React Calibrate    Voice Assistant
                 (GET /latest)      (POST /train)      (Ollama / Groq)
```

---

## Change History

| Date | Version | Changes |
|------|---------|---------|
| 2026-06-12 | 1.0 | Initial code review (5/10) |
| 2026-06-17 | 2.0 | MySQL auth, voice assistant, security overhaul |
| 2026-06-17 | 2.1 | Observability, governance, dead code removal |
| 2026-06-17 | 3.0 | Guardian system integration (elderly care monitoring) |
| 2026-11-29 | 4.0 | Migrated frontend to React 19 SPA and backend to Node.js/Express + Python AI service |

---

## Remaining Issues (Minor)

| # | Severity | Issue |
|---|----------|-------|
| 1 | Low | In-memory sessions lost on restart (by design) |
| 2 | Low | HTML files are monolithic (acceptable for self-contained) |
| 3 | Info | TTS temp cleanup could fail on Windows (edge case) |

---

*Report generated by NeuroSense code review process.*
