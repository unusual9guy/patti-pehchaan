# Patti Pehchaan

WhatsApp-first medicine keeper for Indian families ("patti" is a tablet strip, "pehchaan" is recognition). A caregiver photographs an intact strip; Gemini reads brand, salt, strength, batch, expiry and maker; the strip is matched to a government drug list and saved to the family cabinet. Then it sends dose reminders, expiry and refill alerts and a weekly digest, in English, Hindi or Bangla. Ask "what is this tablet?" with a photo and it answers only when sure, otherwise it says to ask your chemist.

Status: Milestone 0 (photo to saved medicine) and most of M1 (schedules, reminders, alerts, digest, identification) run locally with no accounts or keys. Dashboard, payments and voice are planned. See the build plan doc for setup steps.

## Layout

| Path | What |
|---|---|
| `apps/api` | Hono API + pg-boss worker: WhatsApp webhook, conversation engine, jobs |
| `apps/web` | Next.js landing and dashboard (dashboard planned) |
| `services/ml` | FastAPI: strip extraction, embeddings, closed-set re-rank, catalogue importer |
| `packages/shared` | Types, zod schemas, trilingual copy, WhatsApp templates, identifier thresholds |
| `supabase/migrations` | Schema, RLS, SQL functions |
| `infra` | Dockerfiles, WhatsApp template manifest, Cloud Run notes |
| `docs` | [Diagrams](docs/diagrams/README.md), [ADRs](docs/adr), [copy review](docs/copy-review.md) |

Start with the diagrams: [architecture](docs/diagrams/architecture.md), [data flows](docs/diagrams/data-flows.md), [conversation states](docs/diagrams/conversation-state-machine.md), [ER](docs/diagrams/er-diagram.md).

## Run it locally (Windows PowerShell)

Needs Node 22 (`nvm-windows` or the installer), pnpm 10 and Python 3.12+.

```powershell
corepack enable
pnpm install
pnpm --filter @pp/shared build
pnpm test
pnpm simulate              # prints a full WhatsApp chat, no keys needed
pnpm simulate -- hi        # same in Hindi; bn for Bangla
```

API with stubs (in-memory Postgres, fake WhatsApp and ML):

```powershell
Copy-Item .env.example apps/api/.env
pnpm dev:api               # http://localhost:8080/healthz
```

ML service:

```powershell
cd services/ml
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
pytest -q
uvicorn --factory pp_ml.app:create_app --port 8000
```

Then set `ML_URL=http://localhost:8000` in `apps/api/.env`. Set `EXTRACTOR=gemini` and `GEMINI_API_KEY` in `services/ml/.env` to read real strips.

On macOS or Linux, use `cp` for `Copy-Item` and `source .venv/bin/activate` for the activate line.

## Real WhatsApp

1. Fill the WhatsApp block of `apps/api/.env` from the Meta developer app (test number is fine).
2. Expose port 8080 (for example `cloudflared tunnel --url http://localhost:8080`).
3. In Meta, set the webhook to `https://<tunnel>/webhooks/whatsapp` with your `WA_VERIFY_TOKEN`, and subscribe to `messages`.
4. Submit the templates in `infra/whatsapp/templates.json` for approval; reminders outside the 24-hour window need them.

## Catalogue

```powershell
cd services/ml
python -m pp_ml.catalogue.importer --source jan_aushadhi --file <download.xlsx> --out catalogue.sql
```

Only government lists (NPPA, Jan Aushadhi). No e-pharmacy scraping.

## Checks

`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm templates:check`, `pnpm diagrams:check`, `pnpm er:check`; in `services/ml`: `ruff check .`, `mypy`, `pytest`. CI runs all of them.

Medicine wording is pending pharmacist review ([docs/copy-review.md](docs/copy-review.md)); production refuses to start until it is signed off.
