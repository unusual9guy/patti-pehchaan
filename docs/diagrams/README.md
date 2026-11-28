# Diagrams

Mermaid, rendered by GitHub. Each one is checked in CI: `pnpm diagrams:check` parses every block, `pnpm er:check` compares the ER diagram with the migration.

| File | What it shows | Source of truth |
|---|---|---|
| [architecture.md](architecture.md) | Services, ports and adapters, jobs, auth, PII | `apps/api/src/deps.ts`, `ports.ts`, `adapters/`, `jobs/register.ts` |
| [data-flows.md](data-flows.md) | Sequence per path: intake, identification, reminders, expiry and refill, digest, payments (planned) | `conversation/engine.ts`, `jobs/handlers.ts`, `services/ml/pp_ml/app.py` |
| [conversation-state-machine.md](conversation-state-machine.md) | WhatsApp states, keywords in en/hi/bn, button ids | `conversation/engine.ts`, `packages/shared/src/i18n` |
| [er-diagram.md](er-diagram.md) | All 17 tables, keys, RLS, SQL functions | `supabase/migrations/` |

Change the code and its diagram in the same commit.
