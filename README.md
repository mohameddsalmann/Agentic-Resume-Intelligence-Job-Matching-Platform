# Agentic Resume Intelligence & Job Matching Platform

A Vercel-native Next.js app that transforms messy resumes into ATS-ready profiles, auto-fills employer forms, computes job-fit scores, and maintains versioned tamper-evident audit trails — with human approval at every step.

## 60-Second CTO Demo

1. Open the live link.
2. Click **Run CTO Demo** — it loads a sample resume + job description and runs the full agentic workflow automatically.
3. Watch the **System Status** card (LLM / RAG / Audit / Approval / Submission), the extracted candidate profile, fit score, ATS improvements, **RAG Evidence Used**, and the tamper-evident audit trail.
4. Click **Verify Chain** → green "Audit chain verified".
5. Toggle **Human Approval** → only then do export / mock employer submission unlock.

## Architecture

```
        Single-Page Next.js UI (React, Tailwind, Framer Motion)
                          |
              Next.js Route Handler (/api/*)
                          |
            TypeScript Agentic Workflow (lib/agent)
                          |
  Input Validation -> Candidate Extraction -> Normalization
        -> RAG Retrieval (Upstash Vector + embeddings)
        -> JD Analysis -> Fit Scoring
        -> ATS Resume + Employer Form
        -> Versioning -> Tamper-Evident Audit Trail
                          |
                 Human Approval Gate
                          |
        Export (PDF/JSON)  |  Mock Employer Submit (locked until approved)
```

- **LLM**: OpenAI-compatible chat (Groq primary, OpenRouter fallback) with multi-model failover.
- **Embeddings**: dedicated provider (OpenAI `text-embedding-3-small`) — chat providers don't do embeddings.
- **RAG**: Upstash Vector seeded from `/knowledge_base` markdown rules.

## Screenshots

> Add captures to `/assets` and they'll render here.

- `/assets/demo-dashboard.png` — full dashboard after running the CTO demo
- `/assets/rag-evidence.png` — RAG Evidence Used panel with sources + "used for"
- `/assets/audit-verified.png` — green audit-chain verification
- `/assets/employer-payload.png` — mock employer payload locked until approval

## CTO Demo Checklist

- [x] Paste mode works without upload
- [x] Demo mode works without keys (deterministic mock outputs)
- [x] Live mode works with Groq/OpenRouter (multi-model failover)
- [x] RAG evidence works with Upstash Vector + a real embeddings provider
- [x] Audit chain verifies green (real SHA-256 hash chain, even in demo)
- [x] Mock employer submit is blocked until human approval
- [x] `npm run build` passes
- [x] Deploys cleanly on Vercel (single project, no Docker/DB)

## Features

- **Resume paste mode** (primary) + optional PDF/DOCX upload via Vercel Blob
- **11-step agentic workflow** with animated progress timeline
- **2–3 grouped LLM calls** (not 11 separate calls) to avoid Vercel timeout
- **Field-level confidence scoring** with honest status labels: `source_confirmed`, `inferred`, `missing`, `needs_review`, `externally_verified`
- **Anti-fabrication**: AI never invents missing data — fields are marked `missing` with `confidence: 0.0`
- **RAG evidence** from Upstash Vector (ATS rules, scoring rubrics, hiring criteria)
- **ATS resume improvements** with before/after bullets and evidence per change
- **Job-fit score** with matched/missing skills and evidence per skill
- **Employer form auto-fill** with `needs_review` flags for uncertain fields
- **Resume version history** (v1 original → v2 ATS → v3 job-specific)
- **Tamper-evident audit trail** with SHA-256 hash chain + verification endpoint
- **Human approval required** before export or mock employer submission
- **Demo mode**: works perfectly without any API keys — deterministic mock outputs
- **Export**: ATS resume PDF (client-side via pdf-lib), profile/form/audit JSON

## Tech Stack

- Next.js 15 (App Router), TypeScript, Tailwind CSS v4
- Framer Motion, Lucide React, react-dropzone, pdf-lib
- Zod for schema validation
- OpenAI-compatible LLM (Groq/OpenRouter) via `openai` npm package
- Upstash Vector for RAG
- Vercel Blob for file uploads
- Next.js Route Handlers (no separate backend server)

## Quick Start

### 1. Run locally (demo mode — no API keys needed)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The app works in **demo mode** without any environment variables. Click **"Load Recruiter Demo"** to preload a sample resume and job description, then click **"Run Agentic Matching"** to see the full workflow with deterministic mock outputs.

### 2. Run with real AI (optional)

Create a `.env` file (copy from `.env.example`):

```bash
cp .env.example .env
```

Add your LLM credentials:

```env
OPENAI_API_KEY=your-key-here
OPENAI_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=llama-3.3-70b-versatile
```

Restart `npm run dev`. The app will now use real LLM calls for candidate extraction, JD analysis, fit scoring, and ATS optimization.

### 3. Seed Upstash Vector (for real RAG)

RAG needs **two** things: a vector DB (Upstash) and a real **embeddings** provider.
Groq/OpenRouter chat models do **not** produce embeddings, so set a dedicated
embeddings endpoint (OpenAI works well). Until both are configured, the app
honestly reports `RAG: Not configured`.

1. Create an Upstash Vector index at [upstash.com](https://upstash.com).
2. Add to `.env`:

```env
# Embeddings (dedicated — required for RAG)
EMBEDDING_API_KEY=sk-...your-openai-key
EMBEDDING_BASE_URL=https://api.openai.com/v1
EMBEDDING_MODEL=text-embedding-3-small

# Vector DB
UPSTASH_VECTOR_REST_URL=https://your-index.upstash.io
UPSTASH_VECTOR_REST_TOKEN=your-token
```

> Your Upstash index dimension must match the embedding model
> (`text-embedding-3-small` = **1536**).

3. Run the seed script (chunks `/knowledge_base`, embeds, upserts to Upstash):

```bash
npm run seed:rag
```

After seeding, run an analysis and the **RAG Evidence Used** panel will show real
retrieved chunks from `ats_resume_rules.md`, `job_matching_scoring_rubric.md`,
`resume_bullet_writing_rules.md`, `employer_form_mapping_rules.md`, and
`candidate_data_integrity_rules.md`, each labeled with what it influenced.

This loads all markdown files from `/knowledge_base`, chunks them, creates embeddings, and upserts to Upstash Vector. You only need to run this once (or when you update the knowledge base).

When Upstash is configured, the agentic workflow will retrieve relevant ATS rules, scoring rubrics, and hiring criteria as RAG evidence during analysis.

### 4. Enable file uploads (optional)

Add to `.env`:

```env
BLOB_READ_WRITE_TOKEN=your-vercel-blob-token
```

Without this, file upload will still extract text but won't store the file in Vercel Blob. Paste mode always works regardless.

## Deploy on Vercel

1. Push this repo to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import the repo.
3. Add environment variables in the Vercel dashboard (or skip for demo mode):
   - `OPENAI_API_KEY`
   - `OPENAI_BASE_URL`
   - `LLM_MODEL`
   - `UPSTASH_VECTOR_REST_URL`
   - `UPSTASH_VECTOR_REST_TOKEN`
   - `BLOB_READ_WRITE_TOKEN`
4. Click **Deploy**.

The app deploys as a single Vercel project. No Docker, no separate backend, no local database.

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `OPENAI_API_KEY` | No | LLM API key (Groq/OpenRouter/OpenAI). Without it, demo mode activates. |
| `OPENAI_BASE_URL` | No | LLM base URL (e.g., `https://api.groq.com/openai/v1`) |
| `LLM_MODEL` | No | Primary model(s), comma-separated (default: `llama-3.3-70b-versatile`) |
| `FALLBACK_API_KEY` | No | Fallback LLM key (OpenRouter). Used if primary fails |
| `FALLBACK_BASE_URL` | No | Fallback LLM base URL (e.g., `https://openrouter.ai/api/v1`) |
| `FALLBACK_MODEL` | No | Fallback model(s), comma-separated |
| `EMBEDDING_API_KEY` | RAG | Dedicated embeddings key (e.g., OpenAI). Required for RAG |
| `EMBEDDING_BASE_URL` | RAG | Embeddings base URL (e.g., `https://api.openai.com/v1`) |
| `EMBEDDING_MODEL` | RAG | Embedding model (default: `text-embedding-3-small`) |
| `UPSTASH_VECTOR_REST_URL` | RAG | Upstash Vector REST URL for RAG |
| `UPSTASH_VECTOR_REST_TOKEN` | RAG | Upstash Vector REST token |
| `BLOB_READ_WRITE_TOKEN` | No | Vercel Blob token for file uploads |
| `NEXT_PUBLIC_APP_URL` | No | App URL (default: `http://localhost:3000`) |

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/analyze-candidate` | Run the 11-node agentic workflow |
| POST | `/api/upload-resume` | Upload PDF/DOCX, extract text |
| POST | `/api/mock-employer-submit` | Mock employer submission (requires `human_approved: true`) |
| POST | `/api/verify-audit-chain` | Verify SHA-256 audit hash chain |
| POST | `/api/export/candidate-profile` | Download candidate profile JSON |
| POST | `/api/export/employer-form` | Download employer form JSON |
| POST | `/api/export/audit-trail` | Download audit trail JSON |

## Demo Mode

Demo mode activates when `OPENAI_API_KEY` is missing. The app:
- Shows a "Demo mode active" banner
- Returns deterministic mock outputs with the exact same schema as real outputs
- Includes confidence scores, hash chain, evidence, and all panels
- Works perfectly for recruiter demos without any credentials

## Project Structure

```
/app              # Next.js App Router (pages + API routes)
/components       # React components (Hero, Dashboard, panels)
/lib              # Core logic (agent, schemas, RAG, parsers, audit)
/knowledge_base   # Markdown files for RAG seeding
/scripts          # seed-rag.ts for Upstash Vector seeding
```

## Safety

- AI never invents missing data — fields are marked `missing` or `needs_review`
- Human approval is always required before export or submission
- Mock employer endpoint returns 403 without `human_approved: true`
- No real employer submissions are ever made
- Protected traits are never evaluated
- All outputs are evidence-backed
