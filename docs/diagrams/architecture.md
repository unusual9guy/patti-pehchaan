# System architecture

Every box below exists in code except the ones marked **planned**. Names match the code: job names are `JOBS` in `apps/api/src/ports.ts`, ports are the interfaces in the same file, adapters live in `apps/api/src/adapters/`.

```mermaid
flowchart LR
  subgraph phone["Family phones"]
    CG["Caregiver<br/>WhatsApp, role owner or co_caregiver"]
    PT["Patient<br/>WhatsApp, may have no phone"]
  end

  subgraph meta["Meta"]
    WA["WhatsApp Cloud API<br/>graph.facebook.com/v23.0<br/>auth: Bearer WA_ACCESS_TOKEN"]
  end

  subgraph gcp["Google Cloud Run, asia-south1"]
    API["pp-api, Hono on Node 22<br/>GET /healthz<br/>GET /webhooks/whatsapp verify<br/>POST /webhooks/whatsapp receive<br/>GET /q/TOKEN public medicine page"]
    WRK["pp-worker, same image<br/>pg-boss workers + IST crons<br/>min instances 1"]
    ML["pp-ml, FastAPI on Python 3.13<br/>POST /v1/extract<br/>POST /v1/embed<br/>POST /v1/identify<br/>auth: Bearer ML_SHARED_SECRET"]
    WEB["apps/web, Next.js 16<br/>landing page now<br/>dashboard planned"]
  end

  subgraph supa["Supabase, ap-south-1 Mumbai"]
    PG[("Postgres 15+<br/>pgvector + pg_trgm<br/>RLS on every table")]
    BOSS[("schema pgboss<br/>job queue")]
    AUTH["Supabase Auth<br/>planned, dashboard login"]
  end

  R2[("Cloudflare R2<br/>bucket patti-pehchaan-private<br/>households/HID/strips/UUID.jpg<br/>households/HID/queries/UUID.jpg<br/>households/HID/labels/JOB.pdf")]
  GEM["Gemini API<br/>gemini-2.5-flash<br/>structured JSON, temperature 0"]
  VTX["Vertex AI multimodal embeddings<br/>1408 dims<br/>planned, stub until GCP project"]
  RZP["Razorpay subscriptions<br/>planned"]
  TTS["Google TTS voice notes<br/>planned"]

  CG -->|"text, photo, button tap"| WA
  PT -->|"Taken, Later, Skip"| WA
  WA -->|"POST webhook JSON<br/>X-Hub-Signature-256 HMAC-SHA256"| API
  API -->|"200 ok fast, then enqueue wa.inbound<br/>singletonKey in:wamid"| BOSS
  BOSS -->|"wa.inbound, image.embed,<br/>reminder.send, dose.escalate,<br/>dose.expand_day, alerts.expiry_scan,<br/>digest.weekly, label.render"| WRK
  WRK -->|"GET media-id, GET url<br/>POST phone-number-id/messages<br/>timeout 15 s"| WA
  PT -->|"scans label QR, GET /q/TOKEN<br/>no login"| API
  WA -->|"messages, templates"| CG
  WA -->|"reminders"| PT
  WRK -->|"SQL via postgres.js, service role<br/>bypasses RLS, filters household_id"| PG
  WRK -->|"PutObject, GetObject<br/>S3 API"| R2
  WRK -->|"HTTP JSON, base64 images<br/>timeout ML_TIMEOUT_MS 45000"| ML
  ML -->|"generate_content with response_schema<br/>timeout GEMINI_TIMEOUT_S 30"| GEM
  ML -.->|"planned"| VTX
  WEB -.->|"anon key + user JWT<br/>RLS scopes rows"| PG
  WEB -.-> AUTH
  RZP -.->|"POST /webhooks/razorpay planned<br/>X-Razorpay-Signature"| API
  WRK -.->|"planned"| TTS
```

## Public medicine page

`GET /q/:token` (`apps/api/src/public-page.ts`) is the only unauthenticated endpoint. It looks the token up in `qr_tokens` and renders plain HTML in the patient's language: name, strength, purpose, the caregiver-entered schedule (from the `schedules` row through `buildLabelModel`), expiry and an "ask your chemist" line. It shows no phone, patient name or id. Unknown, revoked and stopped-medicine tokens return the same 404 body. Every response carries `X-Robots-Tag: noindex` and `Cache-Control: no-store`. `PUBLIC_BASE_URL` is the origin that QR links use.

## Ports and adapters

| Port (`ports.ts`) | Real adapter | Local fake (no keys) | Chosen when |
|---|---|---|---|
| `WhatsAppClient` `send(to, OutMsg)`, `fetchMedia(mediaId)` | `CloudWhatsApp` | `FakeWhatsApp` records sends | `WA_PHONE_NUMBER_ID` and `WA_ACCESS_TOKEN` set |
| `MlClient` `extract`, `embed`, `identify` | `HttpMl` to services/ml | `FakeMl` in-process, same decision rule | `ML_URL` set |
| `MediaStore` `put`, `get`, `signedUrl` | `R2Store` | `MemoryStore` | all three `R2_*` keys set |
| `JobQueue` `send`, `work`, `schedule` | `BossQueue` (pg-boss) | `MemoryQueue` drained in-process | `DATABASE_URL` set |
| `PdfRenderer` `render(html)` to A4 PDF | `ChromiumPdf` (playwright-core, local Noto fonts) | `FakePdf` records html | `PDF_RENDERER=chromium` |
| `Db` `query`, `tx` | `postgresDb` (postgres.js, `prepare:false`) | `pgliteDb` (PGlite + vector + pg_trgm, real migrations) | `DATABASE_URL` set |

`APP_ENV=production` refuses every fake, the default secrets, and any clinical copy still marked `review: "pending"` (`apps/api/src/config.ts`). The ML service has the same guard (`services/ml/pp_ml/config.py`).

## Jobs

| Job | Enqueued by | Payload | Retries, delay, per-try timeout | Idempotency |
|---|---|---|---|---|
| `wa.inbound` | `POST /webhooks/whatsapp` | `Inbound` (id, from, name, at, kind + fields) | 3, 5 s backoff, 120 s | `inbound_messages.wa_message_id` primary key |
| `image.embed` | capture | `{ referenceImageId: uuid }` | 5, 30 s, 120 s | overwrites the same row |
| `dose.expand_day` | cron `5 0 * * *` IST | `{}` | 3, 60 s, 300 s | unique `(schedule_id, slot, scheduled_for)` |
| `reminder.send` | expand, snooze | `{ patientId, scheduledFor ISO, snooze? }` | 3, 20 s, 60 s | singletonKey `rem:patient:time`, skips confirmed doses |
| `dose.escalate` | expand | `{ patientId, scheduledFor ISO }` | 3, 20 s, 60 s | alert `dedupe_key unconfirmed:patient:time` |
| `alerts.expiry_scan` | cron `0 9 * * *` IST | `{}` | 2, 300 s, 900 s | alert `dedupe_key type:strip_id` |
| `digest.weekly` | cron `0 19 * * 0` IST | `{}` | 2, 300 s, 900 s | none (weekly) |
| `label.render` | label request (`label_jobs` row) | `{ householdId, jobId }` | 3, 30 s, 180 s | `label_jobs.status` queued, rendered, sent or failed; a `sent` job is skipped. Sends the PDF as a WhatsApp `document` (signed R2 URL, `pehchaan-labels.pdf`) |

Retry policy is `JOB_POLICY` in `apps/api/src/adapters/queue.ts`. `label.render` is the exception: a failed render or send sets `label_jobs.status = failed` with the error and rethrows so pg-boss retries. A send that fails is written to `outbound_messages` with `status = failed` and does not fail the job. An error inside `wa.inbound` replies `error_generic` to the sender and is logged.

## PII handling

- Phone numbers are stored E.164 without `+`. Logs carry only the last 4 digits (`maskPhone`). Message bodies and image bytes are never logged, in either service.
- R2 keys hold household and image UUIDs only, never names or phone numbers. The bucket is private.
- A failed read (retake) keeps the extraction JSON for pipeline review and drops the photo.
- Consent is asked before anything is stored (`consent` message, `consent_records.version = 2026-11-28.v1`). STOP pauses all messages. Declining stores nothing.
- Dashboard users (planned) reach rows only through RLS (`supabase/migrations/20261128000002_rls.sql`). `conversations`, `inbound_messages` and `outbound_messages` have RLS on and no policies, so only the service role can read them.
