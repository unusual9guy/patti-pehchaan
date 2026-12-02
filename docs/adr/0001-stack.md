# 0001 Stack

Status: accepted, 28 Nov 2026

Decision
- API and worker: TypeScript on Node 22, Hono, pg-boss on the same Postgres.
- ML: Python FastAPI service (Gemini structured output, embeddings, re-rank). Python because the vision and catalogue tooling is better there.
- Data: Supabase Postgres in Mumbai with RLS and pgvector. Private Cloudflare R2 bucket for photos.
- Web: Next.js dashboard (planned). Payments: Razorpay. Voice: Google TTS (planned).
- Deploy: Cloud Run asia-south1 through GitHub Actions (not wired yet).

Why
- One Postgres for data, vectors and the job queue keeps ops small for a solo founder.
- Indian region for every store, since medicine data is health data under the DPDP Act.

Consequences
- pg-boss needs a session-mode connection (port 5432), not the transaction pooler.
- Two languages in the repo; the shared contract lives in `packages/shared` (TS) and `pp_ml/schemas.py` (Python).
