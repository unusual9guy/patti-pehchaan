# CLAUDE.md

WhatsApp medicine keeper for Indian families. Master spec: `docs/prd/PRD_Pehchaan.md`. Read `docs/diagrams/README.md` before changing behaviour.

## Rules
- Never guess a medicine. Identifier answers only at top ≥ 0.85 and margin ≥ 0.15 (`packages/shared/config/identifier.json`); otherwise ask-chemist or not-in-cabinet.
- Schedules come only from caregiver taps. Never derive dosing from photo text.
- Every household query filters by `household_id`. The server uses the service role and bypasses RLS.
- Every external service sits behind a port with a local fake. Tests must run with no keys and no network.
- User-facing text lives in `packages/shared/src/i18n/messages.ts`, in en, hi and bn. Medicine wording starts as `review: "pending"`.
- Catalogue data comes from NPPA and Jan Aushadhi only.
- Store only the last 4 digits of a phone in logs. Photos go to private R2 under `households/<id>/`.
- Never commit secrets. `.env.example` lists every key.
- New diagrams use `/archify`, output to `docs/diagrams/`. `docs/business` is local-only PII (gitignored): do not read or commit.

## Change together
- Migration ↔ `docs/diagrams/er-diagram.md` (`pnpm er:check`).
- Conversation states or button ids ↔ `docs/diagrams/conversation-state-machine.md`.
- Jobs, ports or endpoints ↔ `docs/diagrams/architecture.md` and `data-flows.md`.
- Template copy ↔ `infra/whatsapp/templates.json` (`node scripts/gen-templates.mjs`).

## Commands
- `pnpm --filter @pp/shared build` first; API and scripts import its `dist`.
- `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm simulate`.
- `pnpm templates:check`, `pnpm diagrams:check`, `pnpm er:check`.
- ML: `cd services/ml && pytest -q && ruff check . && mypy`.

## Done means
Tests, typecheck and all checks pass, and the diagrams match the code.
