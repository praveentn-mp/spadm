# SPADM — Scenario Planning & Decision Making

An AI-assisted decision analysis platform for enterprise scenario planning. SPADM combines structured multi-criteria decision-making (MCDM) algorithms with LLM-powered scenario generation to help teams evaluate complex decisions systematically.

---

## Features

- **AI Scenario Generator** — Generates hypothetical enterprise B2B consulting use cases (McKinsey/BCG-style)
- **Multi-Criteria Decision Analysis** — AHP, TOPSIS, WSM, Monte Carlo, and domain-specific custom algorithms
- **Pairwise Comparison Matrices** — Interactive AHP-style factor and option comparisons with consistency ratio validation
- **LLM-Powered Analysis** — Metadata-safe prompting (raw matrix values never sent to LLM); LLM generates algorithm logic against pre-injected data
- **Custom Algorithm Recommendations** — LLM suggests domain-specific algorithms (VIKOR, ELECTRE, etc.) beyond the 4 standard ones
- **Rich Visualisations** — Score ranking bar charts, multi-factor radar, stacked bar (factor contributions), factor weight pie/donut, confidence interval error bars, options×factors heatmap
- **Resume / Continue** — Draft and in-progress experiments can be resumed from where they left off
- **Export** — Full experiment export as JSON (use case, config, matrices, algorithm code, results, chart data)

---

## Tech Stack

| Layer     | Technology                                      |
|-----------|------------------------------------------------|
| Backend   | Python 3.11+, FastAPI, SQLAlchemy (async), PostgreSQL |
| Auth      | JWT (python-jose, passlib/bcrypt)              |
| LLM       | Ollama (local) or Azure OpenAI                 |
| Compute   | NumPy (MCDM algorithms, Monte Carlo)           |
| Frontend  | React 18, TypeScript, Vite                     |
| UI        | MUI (Material UI) v5                           |
| Charts    | Recharts v2                                    |
| State     | Zustand                                        |

---

## Prerequisites

- **Python 3.11+** with `pip` and `venv`
- **Node.js 18+** with `npm`
- **PostgreSQL 14+** running locally (or via Docker)
- **Ollama** (for local LLM) — or Azure OpenAI credentials

### Install Ollama (macOS)

```bash
brew install ollama
ollama serve          # starts the Ollama server on port 11434
ollama pull gemma3:1b # pull the default model (or any model you prefer)
```

---

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/your-org/spadm.git
cd spadm
```

### 2. Create the PostgreSQL database

```bash
psql -U postgres -c "CREATE DATABASE spadm;"
```

### 3. Configure environment variables

Copy the example and edit as needed:

```bash
cp .env.example .env   # or create .env from scratch (see below)
```

Minimal `.env`:

```env
# Database
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/spadm
DATABASE_URL_SYNC=postgresql://postgres:postgres@localhost:5432/spadm

# LLM — choose "ollama" or "azure_openai"
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=gemma3:1b

# Azure OpenAI (only needed if LLM_PROVIDER=azure_openai)
# AZURE_OPENAI_API_KEY=your-key-here
# AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com/
# AZURE_DEPLOYMENT=gpt-4o
# API_VERSION=2024-05-01-preview

# Ports (optional — defaults below)
BACKEND_PORT=7776
FRONTEND_PORT=7777

# JWT secret — change in production
SECRET_KEY=spadm-secret-key-change-in-production-2024
```

---

## Running the App

Open **two terminal windows** — one for the backend, one for the frontend.

### Terminal 1 — Backend

```bash
./start-backend.sh
```

This will:
1. Create a Python virtual environment (`.venv/`) if it doesn't exist
2. Install all Python dependencies from `backend/requirements.txt`
3. Start the FastAPI server on **port 7776** with hot-reload

API docs: [http://localhost:7776/docs](http://localhost:7776/docs)

### Terminal 2 — Frontend

```bash
./start-frontend.sh
```

This will:
1. Install npm dependencies if `node_modules/` doesn't exist
2. Start the Vite dev server on **port 7777**

App URL: [http://localhost:7777](http://localhost:7777)

---

## First-time Setup

1. Open [http://localhost:7777](http://localhost:7777)
2. Click **Register** on the login page to create an account
3. You'll be redirected to the Dashboard automatically

To seed the database with demo users, run:

```bash
cd backend
source ../.venv/bin/activate
python -m app.seed
```

---

## Manual Setup (without the shell scripts)

### Backend

```bash
cd spadm
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

pip install -r backend/requirements.txt

cd backend
uvicorn app.main:app --host 0.0.0.0 --port 7776 --reload
```

### Frontend

```bash
cd spadm/frontend
npm install
npx vite --port 7777 --host
```

---

## Project Structure

```
spadm/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, startup
│   │   ├── config.py            # Settings (pydantic-settings, .env)
│   │   ├── database.py          # SQLAlchemy async engine + create_tables()
│   │   ├── models.py            # ORM models (Experiment, Scenario, DecisionRun, User)
│   │   ├── schemas.py           # Pydantic request/response schemas
│   │   ├── auth.py              # JWT helpers, password hashing
│   │   ├── seed.py              # Demo data seeder
│   │   ├── routers/
│   │   │   ├── auth.py          # POST /auth/login, /auth/register
│   │   │   └── experiments.py   # All experiment endpoints
│   │   └── services/
│   │       ├── llm_service.py   # LLM prompting (use-case gen, algo recommendation, code gen)
│   │       ├── execution_service.py  # Safe Python code execution + result validation
│   │       └── scenario_service.py   # AHP weights, chart data computation
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── App.tsx              # Routes
│   │   ├── api/client.ts        # Axios API client
│   │   ├── components/
│   │   │   ├── Layout.tsx
│   │   │   ├── ComparisonMatrix.tsx
│   │   │   ├── CodeViewer.tsx
│   │   │   └── ResultsCharts.tsx  # All chart components (bar, radar, heatmap, pie, CI)
│   │   ├── pages/
│   │   │   ├── Login.tsx
│   │   │   ├── Dashboard.tsx
│   │   │   ├── NewExperiment.tsx   # Multi-step experiment wizard (create + edit/resume)
│   │   │   └── ExperimentDetail.tsx
│   │   ├── store/authStore.ts
│   │   └── types/index.ts
│   └── package.json
├── start-backend.sh
├── start-frontend.sh
└── .env                         # Not committed — create from the template above
```

---

## API Overview

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Get JWT token |
| GET | `/api/experiments` | List experiments |
| POST | `/api/experiments` | Create experiment |
| GET | `/api/experiments/{id}` | Get experiment (with scenario + runs) |
| PUT | `/api/experiments/{id}` | Update experiment |
| DELETE | `/api/experiments/{id}` | Delete experiment |
| POST | `/api/experiments/generate-use-case` | AI: generate a scenario description |
| POST | `/api/experiments/{id}/generate-factors` | AI: generate factors + options |
| PUT | `/api/experiments/{id}/scenario` | Save comparison matrices |
| POST | `/api/experiments/{id}/auto-fill-weights` | AI: auto-fill comparison matrices |
| GET | `/api/experiments/{id}/algorithms` | Get algorithm recommendations |
| POST | `/api/experiments/{id}/generate-code` | Generate algorithm code (preview) |
| POST | `/api/experiments/{id}/decision-runs` | Execute a decision run |
| GET | `/api/experiments/{id}/decision-runs` | List decision runs |
| GET | `/api/experiments/{id}/export` | Export full experiment as JSON |

Full interactive docs: [http://localhost:7776/docs](http://localhost:7776/docs)

---

## LLM Configuration

### Ollama (default)

```env
LLM_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=gemma3:1b   # or llama3.2, mistral, etc.
```

Larger models (e.g. `llama3.2:3b`, `mistral`) produce better code quality and more relevant algorithm suggestions. The app degrades gracefully to deterministic fallback algorithms if the LLM is unavailable or returns invalid output.

### Azure OpenAI

```env
LLM_PROVIDER=azure_openai
AZURE_OPENAI_API_KEY=your-key
AZURE_OPENAI_ENDPOINT=https://your-resource.openai.azure.com/
AZURE_DEPLOYMENT=gpt-4o
API_VERSION=2024-05-01-preview
```

---

## Troubleshooting

**Backend fails to connect to PostgreSQL**
- Confirm PostgreSQL is running: `pg_isready`
- Verify `DATABASE_URL` in `.env` matches your credentials

**Ollama model not found**
- Run `ollama pull gemma3:1b` (or the model name in your `.env`)
- Confirm Ollama is running: `curl http://localhost:11434/api/tags`

**Port already in use**
- The startup scripts automatically kill existing processes on the configured ports
- Or manually: `lsof -ti :7776 | xargs kill -9`

**Database schema out of date**
- Tables are created/migrated automatically on startup via `create_tables()` in `database.py`
- If you need a clean reset: `psql -U postgres -c "DROP DATABASE spadm; CREATE DATABASE spadm;"`
