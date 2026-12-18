# Candidate Copilot

**Grounded, anti-fabrication AI career workbench** that turns a candidate's real resume into job-specific, ATS-safe CVs—with durable LangGraph Human-in-the-Loop (HITL) pauses, deterministic 2-layer hallucination enforcement, and pixel-clean WeasyPrint PDF export.

> Built as a decoupled monorepo (**Next.js 16 + TypeScript** frontend, **FastAPI + LangGraph** backend, **Supabase** Postgres/Auth/Storage). The archived legacy prototype is preserved under git tag `legacy-v0`.

---

## Why This Exists

Most "AI resume tailors" quietly invent metrics, inflate job scope (`assisted` → `architected`), or drop ungrounded keywords onto a candidate's CV. **Candidate Copilot** treats fabrication as a hard systems-engineering invariant:

1. **Source-of-truth extraction first:** Every bullet carries a page/line citation (`CV P1:L11`) and pauses at **HITL Gate 1** so the candidate verifies or edits facts before any tailoring runs.
2. **Ask before claiming:** Unmet JD requirements trigger **HITL Gate 2**—unanswered-by-default clarifying questions with explicit tri-state skips (`No experience`, `Omit safely`, `Unsure`).
3. **2-Layer Anti-Fabrication Gate:** Every rewritten bullet is audited in deterministic Python against an immutable `EvidencePool` (numbers, percentages, currencies, dates, scope verbs, qualifiers, canonical tech skills, attribution shifts) plus a semantic inflation judge. Violations get at most **1 bounded retry**; persistent fabrications **auto-revert to the original wording**.
4. **Honest coverage math:** Requirement coverage (`must_have` = 3×, `nice_to_have` = 1×) is computed in code only after verifying every LLM-cited quote exists verbatim in the source CV.

---

## System Architecture

```mermaid
flowchart LR
  subgraph Web["apps/web — Next.js 16 (Vercel)"]
    UI["8-Stage Editorial Workbench<br/>Split-Diff · Live A4 Preview · J/K/A/R/E"]
    AuthClient["Supabase SSR Auth<br/>Anonymous Guest + Magic Link / OAuth"]
    BYOK["Optional BYOK<br/>sessionStorage only"]
  end

  subgraph API["apps/api — FastAPI + LangGraph (Cloud Run, zero PyTorch)"]
    JWT["ES256 JWKS Auth +<br/>Atomic Quota & Lock Guards"]
    Ingest["3-Tier Hybrid Ingestion Router<br/>Tier 1 PyMuPDF/DOCX → Quality Gate → Tier 2 VLM"]
    Graph["LangGraph StateGraph<br/>AsyncPostgresSaver + Real SSE Stream"]
    Audit["2-Layer Anti-Fabrication Gate<br/>Deterministic EvidencePool + Semantic Judge"]
    Export["WeasyPrint ATS PDF & Markdown<br/>EN LTR + Arabic RTL (&lt;bdi dir='ltr'&gt;)"]
  end

  subgraph Supabase["Supabase (Postgres 17 + Auth + Storage)"]
    PubDB["public.* tables (RLS)<br/>sessions · master_profiles · cv_versions · quotas"]
    LGDB["langgraph.* private schema<br/>checkpoints · blobs · writes (REVOKE ALL)"]
    Bucket["Private 'resumes' Bucket<br/>5 MB cap · folder-scoped RLS"]
  end

  LLM["Provider-Agnostic LLM Chain<br/>OpenRouter → Groq → Ollama / BYOK"]

  UI -->|"HTTPS + Bearer JWT"| JWT
  UI <-->|"Authenticated fetch SSE (/stream)"| Graph
  AuthClient -->|"Anonymous / Email / OAuth"| Supabase
  BYOK -.->|"X-BYOK-* headers (SSRF-checked)"| JWT
  JWT --> Ingest --> Graph --> Audit --> Export
  Graph <-->|"psycopg3 AsyncConnectionPool<br/>(prepare_threshold=None)"| LGDB
  JWT <--> PubDB
  Ingest <--> Bucket
  Graph <-->|"Structured JSON + repair loop"| LLM
```

---

## Core Engineering Highlights

### 1. LangGraph Durable HITL Workflow (`apps/api/app/graph/`)

Sessions survive tab closes, browser refreshes, and container restarts via `AsyncPostgresSaver` in a dedicated, `REVOKE ALL`-isolated `langgraph` Postgres schema:

```mermaid
flowchart TD
  Start(["POST /api/v1/sessions (202)"]) --> Parse["ingest_and_parse<br/>3-Tier Router + Hyperlinks"]
  Parse --> Extract["extract_profile<br/>Pydantic v2 + Source Spans"]
  Extract --> Gate1{{"INTERRUPT 1: review_profile<br/>(awaiting_profile_review)"}}
  Gate1 -->|"POST /resume-profile<br/>(Atomic 409 lock guard)"| JD["fetch_and_analyze_jd<br/>Boilerplate Gate + Requirements"]
  JD --> Match["match_requirements<br/>Code-Verified Verbatim Quotes"]
  Match --> Clarify["generate_clarifications<br/>Targeted Gap Questions"]
  Clarify --> Gate2{{"INTERRUPT 2: clarify_gaps<br/>(awaiting_clarification)"}}
  Gate2 -->|"POST /resume-clarifications<br/>(Atomic 409 lock guard)"| Rewrite["tailor_bullets<br/>Grounded Rewrites"]
  Rewrite --> L1["Layer 1 Deterministic Audit<br/>+ Layer 2 Semantic Audit"]
  L1 -->|"Violations & retry < 1"| Rewrite
  L1 -->|"Violations & retry == 1"| Revert["Auto-Revert Flagged Bullets<br/>to Original Source Text"]
  L1 -->|"Clean PASS"| Save["Save cv_versions +<br/>Coverage After"]
  Revert --> Save
  Save --> Done(["completed → Split-Diff & Export"])
```

- **Concurrency & Idempotency:** Resume endpoints acquire an atomic Postgres `processing_lock_until` lease (`SESSION_LOCK_SECONDS=360` by default to accommodate slower free-tier reasoning models). Duplicate concurrent submissions return `409 Conflict`.
- **Supavisor Compatibility:** Configured with `prepare_threshold=None` and `row_factory=dict_row` for PgBouncer transaction-mode pooling (`SUPABASE_DB_POOL_MODE=transaction`).

### 2. 3-Tier Hybrid CV Ingestion Router (`apps/api/app/ingestion/`)

| Tier | Engine | When It Runs | Key Capability |
| :--- | :--- | :--- | :--- |
| **Tier 1 (Fast Path)** | `pymupdf4llm` / `pymupdf` (`page.get_links()`) & `python-docx` XML rels | Default for every upload | Sub-second text + exact embedded LinkedIn/GitHub/portfolio hyperlinks |
| **Quality Gate** | Deterministic heuristics (`quality_gate.py`) | After every Tier 1 parse | Flags 8 defects: `image_only_or_scanned`, `low_text_density`, `broken_arabic_shaping`, `reversed_rtl_order`, `multi_column_interleaving`, `garbled_encoding`, `graphic_heavy_layout`, `user_requested_deep_vision` |
| **Tier 2 (VLM API)** | Vision-capable OpenRouter API (`nvidia/nemotron-3.5-super-vl:free` default) | Only when Quality Gate fails or user toggles Deep Vision | Renders up to 3 pages to PNGs in private Storage, parses layout visually, and merges back Tier 1 hyperlinks |
| **Tier 3 (Optional Local OCR)** | Local adapter (`Dockerfile.ocr`, `LOCAL_OCR_ENABLED=true`) | Local dev / offline evals only (`docker compose --profile ocr-local`) | Never bundled in Cloud Run production image (zero PyTorch/CUDA bloat) |

### 3. 2-Layer Anti-Fabrication Audit (`apps/api/app/verification/`)

- **Immutable `EvidencePool`:** Built per bullet from `(original_bullet_text + verified_user_clarification_answers_for_bullet)`.
- **Layer 1 (Deterministic Code):** Flags `UNGROUNDED_METRIC`, `UNGROUNDED_DATE`, `UNGROUNDED_SKILL`, `UNGROUNDED_QUALIFIER` (`automated`, `regression`, `production`, `scalable`, etc.), `SCOPE_INFLATION` (`assisted` → `architected`/`spearheaded`), and `ATTRIBUTION_SHIFT` (pulling metrics from a different role/bullet).
- **Layer 2 (Semantic Judge):** Audits nuanced exaggeration and seniority inflation not captured by token rules.
- **Deterministic Fallback:** Up to 1 rewrite retry; any bullet that still fails is reverted verbatim to the original CV text and transparently surfaced in Stage 6 with violation details and an explicit manual `Override with my wording` control.

### 4. ATS-Safe Export & Security Controls

- **Single-Column A4 Export (`apps/api/app/export/`):** `Classic Harvard` and `Modern Minimal` rendered via WeasyPrint (`fonts-noto-core`, Pango/Cairo/HarfBuzz) + Markdown export, strictly honoring every per-bullet `Accept / Reject / Edit` decision.
- **Arabic RTL PDF Support:** Translates all section headings (`الملخص المهني`, `المهارات الأساسية`, `الخبرات العملية`, `التعليم`), resets RTL `letter-spacing: 0` to preserve Arabic ligatures, and wraps phones, emails, URLs, dates, and mixed Latin technical tokens in XSS-safe `<bdi dir="ltr">` tags.
- **Privacy & Security:** Supabase `ES256` JWKS JWT verification (`leeway=30`), strict RLS on all `public.*` tables and private `resumes` bucket, BYOK headers stored strictly in browser `sessionStorage` with DNS/IP SSRF blocking on `X-BYOK-Base-URL`, atomic Postgres daily quotas (`2/day` guest, `5/day` linked), and **One-Click Delete All My Data** (`DELETE /api/v1/account/data`) wiping Storage objects, `langgraph.*` checkpoints, all domain tables, and the Supabase Auth user.

---

## Repository Layout

```text
.
├── apps/
│   ├── web/                  # Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, TanStack Query, Zustand, Zod
│   └── api/                  # FastAPI, Python 3.12 (uv), LangGraph, psycopg3, PyMuPDF, WeasyPrint
├── supabase/
│   └── migrations/           # 0001_init_schema.sql (RLS, quotas, private storage bucket, langgraph schema)
├── docker-compose.yml        # Local API container (port 8000 -> 8080) + optional ocr-local profile
└── .github/workflows/ci.yml  # Backend (ruff, mypy, pytest) & Frontend (lint, typecheck, build) CI
```

---

## Local Setup

### Prerequisites
- **Node.js 20+** and **npm**
- **Python 3.12+** and **[uv](https://docs.astral.sh/uv/)**
- **Docker Desktop** (recommended for WeasyPrint PDF export on Windows/macOS)
- A **Supabase** project (Anonymous Auth enabled) + an **OpenRouter** (or Groq / Ollama) API key

### 1. Configure Supabase Database & Checkpointer
Apply [supabase/migrations/0001_init_schema.sql](supabase/migrations/0001_init_schema.sql) in your Supabase SQL Editor (or via `supabase db push`), then create the LangGraph checkpoint tables once:

```bash
cd apps/api
cp .env.example .env
# Edit apps/api/.env: set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
# SUPABASE_DB_URL (Session or Transaction Pooler), SUPABASE_DB_POOL_MODE, OPENROUTER_API_KEY
uv sync --dev
uv run python scripts/init_checkpointer.py
```

In the Supabase Dashboard, enable **Authentication → Providers → Anonymous Sign-Ins** and add `http://localhost:3000/**` to **URL Configuration → Redirect URLs**.

### 2. Run the Backend (`apps/api`)

**Option A — Docker (recommended; includes WeasyPrint + Noto Arabic fonts):**
```bash
docker compose up --build api
# API available at http://localhost:8000 (/healthz -> {"status":"ok","persistence":"postgres"})
```

**Option B — Native `uv` (Linux/macOS with Pango/Cairo installed):**
```bash
cd apps/api
uv run uvicorn app.main:app --reload --port 8000
```

### 3. Run the Frontend (`apps/web`)
```bash
cd apps/web
cp .env.example .env.local
# Edit apps/web/.env.local: set NEXT_PUBLIC_API_URL=http://localhost:8000,
# NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run dev
# App available at http://localhost:3000 (offline UI preview at /preview when NEXT_PUBLIC_ENABLE_PREVIEW_MODE=true)
```

---

## Verification & Quality Checks

```bash
# Backend static checks + unit & graph tests
cd apps/api
uv run ruff check app tests scripts
uv run mypy app
uv run pytest -v

# Frontend lint, TypeScript check, and production build
cd apps/web
npm run lint
npm run typecheck
npm run build
```

---

## Production Deployment (Vercel + Google Cloud Run)

### 1. Deploy Backend (`apps/api`) to Google Cloud Run

```bash
export PROJECT_ID="your-gcp-project-id"
export REGION="europe-west2"
export SERVICE_NAME="candidate-copilot-api"
export IMAGE="gcr.io/${PROJECT_ID}/${SERVICE_NAME}:latest"

# Build slim production container (zero PyTorch/CUDA, WeasyPrint + Noto fonts included)
gcloud builds submit ./apps/api --tag "${IMAGE}" --project "${PROJECT_ID}"

# Deploy to Cloud Run (bind secrets via Secret Manager or --set-env-vars)
gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --memory 1Gi \
  --cpu 1 \
  --timeout 300 \
  --set-env-vars "APP_ENV=production,SUPABASE_DB_POOL_MODE=transaction,SESSION_LOCK_SECONDS=360,ALLOWED_ORIGINS=https://your-app.vercel.app" \
  --set-secrets "SUPABASE_URL=SUPABASE_URL:latest,SUPABASE_SERVICE_ROLE_KEY=SUPABASE_SERVICE_ROLE_KEY:latest,SUPABASE_DB_URL=SUPABASE_DB_URL:latest,OPENROUTER_API_KEY=OPENROUTER_API_KEY:latest"
```

Verify the live Cloud Run service:
```bash
curl https://<your-cloud-run-url>/healthz
# Expected: {"status":"ok","persistence":"postgres","env":"production"}
```

### 2. Deploy Frontend (`apps/web`) to Vercel

```bash
cd apps/web
npx vercel login
npx vercel link

# Configure production environment variables in Vercel
npx vercel env add NEXT_PUBLIC_API_URL production            # https://<your-cloud-run-url>
npx vercel env add NEXT_PUBLIC_SUPABASE_URL production       # https://<project-ref>.supabase.co
npx vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production  # Supabase publishable / anon key
npx vercel env add NEXT_PUBLIC_ENABLE_PREVIEW_MODE production # false (or true to keep /preview accessible)

# Deploy to production
npx vercel --prod
```

After deploying, add `https://your-app.vercel.app/**` to Supabase **Authentication → URL Configuration → Redirect URLs** and verify `ALLOWED_ORIGINS` on Cloud Run matches your exact Vercel origin.

---

## Roadmap

- **v1 (Shipped):** Full English 8-stage workbench, Tier 1+2 hybrid CV router, durable `AsyncPostgresSaver` HITL interrupts, 2-layer anti-fabrication audit, Split-Diff Workbench (`J`/`K`/`A`/`R`/`E`), Classic Harvard & Modern Minimal WeasyPrint PDF (EN + Arabic RTL headings/`<bdi>`) & Markdown export, Postgres quotas, BYOK, and One-Click Delete All My Data.
- **v2:** Full EN/AR bilingual UI (`IBM Plex Sans Arabic`, full RTL layout), `python-docx` export, multi-application status tracker, Langfuse observability, and offline ingestion benchmark suite.
- **v3:** Achievement Bank backed by `pgvector` hybrid search (BM25 + cosine via RRF) and PWA support.
