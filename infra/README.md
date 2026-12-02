# infra

- `docker/api.Dockerfile`: API web service and worker (one image, two Cloud Run services).
- `docker/ml.Dockerfile`: FastAPI ML service.
- `whatsapp/templates.json`: generated template bodies to submit to Meta. Regenerate with `node scripts/gen-templates.mjs`.

Deploy target (not automated yet): Cloud Run, region `asia-south1` (Mumbai).

| Service | Image | Min instances | Notes |
|---|---|---|---|
| `pp-api` | api | 0 | Public. Receives the WhatsApp webhook. |
| `pp-worker` | api, cmd `node dist/src/worker.js` | 1 | pg-boss workers and IST crons. Never scale to zero. |
| `pp-ml` | ml | 0 | Internal ingress only. Bearer `ML_SHARED_SECRET`. |

The data stays in India: Supabase `ap-south-1`, Cloud Run `asia-south1`. R2 location hint APAC. Gemini calls go to Google's API; set the GCP project's data region in the build plan before launch.
