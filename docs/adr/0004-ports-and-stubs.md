# 0004 Every external service behind a port, with a local stub

Status: accepted, 28 Nov 2026

Decision
- WhatsApp, ML, storage, queue and clock are interfaces in `apps/api/src/ports.ts` (`WhatsAppClient`, `MlClient`, `MediaStore`, `JobQueue`, `Clock`); the database is `Db` in `apps/api/src/db/db.ts`. Each has a real adapter and a local one: FakeWhatsApp, FakeMl, MemoryStore, MemoryQueue, PGlite.
- `buildDeps` picks the real adapter only when its keys are set. `APP_ENV=production` refuses to start with any stub, or with copy still pending pharmacist review.
- The ML service has the same switch (`EXTRACTOR`, `RERANKER`, `EMBEDDER` = `stub`).

Why
- The whole flow runs and is tested with no accounts, keys or network. Setup can happen in parallel with building.

Consequences
- Fakes must keep the same contract as the real services; the zod and pydantic schemas are the contract.
