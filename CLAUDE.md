# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Pehchaan: a WhatsApp-first medicine keeper for Indian families (cut blister strips lose their identity). Master spec: `docs/prd/PRD_Pehchaan.md`. Languages: en / hi / bn only.

## Rules (non-negotiable)

1. **ALWAYS USE GRAPHIFY to search files or code functions. Never grep.** Query the knowledge graph at `graphify-out/graph.json`:
   - `/graphify query "<question>"`
   - `/graphify path "A" "B"`
   - `/graphify explain "X"`

   If the graph is missing or stale, rebuild it with `/graphify` first, then query. `graphify-out/` is gitignored and local-only.
2. **ALWAYS use the `/delegation` skill to do all tasks unless explicitly told not to.** Opus orchestrates (plans, decides, reviews, talks to the user); Sonnet/Haiku workers do the work.
3. **Use `/archify` for every diagram** (architecture, ER, sequence, state, data flow). Output goes to `docs/diagrams/`. Do not hand-write Mermaid/ASCII.

## Product invariants (from the PRD; never violate)

1. Every patient-facing dosing instruction comes from a human-entered `Schedule`, never a model. Models only extract and translate via fixed templates.
2. Identification is closed-set only (the household's own cabinet). Decision rule: `answer` (top >= 0.85 and margin >= 0.15), `not_in_cabinet` (top < 0.5), else `ask_chemist`. Thresholds live in `packages/shared/config/identifier.json` (single source of truth, also read by `services/ml`).
3. No medical advice.

## Repo reality (read before running scripts)

Only `packages/shared` (`@pp/shared`) and `supabase/` exist today. These are referenced by root scripts/config but **do not exist yet**: `apps/api` (`@pp/api`), `apps/web`, `services/ml` (Python FastAPI), `scripts/check-mermaid.mjs`. So `pnpm dev:api`, `pnpm dev:worker` and `pnpm diagrams:check` will fail until those land. Do not treat that as a bug in your change.

## Commands

pnpm 10.28.0 monorepo (workspaces `apps/*`, `packages/*`), Node >= 22.12 (`.nvmrc`: 22).

Node >= 25 no longer ships corepack, so a corepack-provided `pnpm` shim fails with `Cannot find module ...corepack\dist\pnpm.js`. Either install pnpm (`npm i -g pnpm@10.28.0`) or prefix every command with `npx -y pnpm@10.28.0` instead of `pnpm`.

```
pnpm install
pnpm build        # pnpm -r run build  (tsc -p tsconfig.build.json per package)
pnpm typecheck    # pnpm -r run typecheck
pnpm test         # pnpm -r run test   (vitest run)
pnpm lint         # eslint . (flat config)
pnpm --filter @pp/shared test
pnpm --filter @pp/shared exec vitest run test/alerts.test.ts   # single test file
```

`@pp/shared` exports from `dist/`, so build it before another package consumes it.

## TypeScript / lint conventions

- ESM, `module`/`moduleResolution` NodeNext: relative imports need the `.js` extension (see `packages/shared/src/index.ts`).
- `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` (use `import type` for types). Base config: `tsconfig.base.json`.
- ESLint: `no-console` is an error (only `console.warn/error/info` allowed); unused vars/args must be prefixed `_`. `services/ml/**` is ESLint-ignored.

## Architecture

**`packages/shared`**: pure, dependency-light domain logic (only `zod`), shared by the future API, worker and web. No I/O. Modules re-exported from `src/index.ts`:
- `alerts`: expiry is valid through the LAST day of the printed MM/YYYY month; alert tiers `expiry_30` / `expiry_7` / `expired`; refill threshold 5 days; `duplicateSalts`.
- `schedule` + `time`: expand a `Schedule` into dose instances per patient-local date; `zonedToUtc` converts local wall time to UTC without a date library; `inQuietHours` in `time.ts`.
- `entitlements`: free = 1 patient + 3 active medicines; family = 2 patients, unlimited medicines; Family Rs149/mo or Rs1199/yr.
- `extraction`: zod schemas that mirror `services/ml/pp_ml/schemas.py` (`ExtractResponse`, `EmbedResponse`, `IdentifyResponse`). Keep both sides in sync. The file's comment cites `test/extraction-contract.test.ts`, which does not exist yet (current tests: `alerts`, `i18n`, `schedule`).
- `i18n`: en/hi/bn `MESSAGES` / `LABELS`, `t()`, `label()`, `formatExpiry`. All user-facing copy goes through here.
- `whatsapp`: Cloud API interactive limits (`WA_LIMITS`) and language-independent button/list ids (`ACTION`, `parseAction`) that the conversation engine parses.

**`supabase/migrations`** (3 files, applied in order): `core` (17 tables), `rls`, `functions`.
- Enums are `CHECK` constraints, not PG enums. Every tenant row carries `household_id`.
- RLS is on for all tables. Policies use `SECURITY DEFINER` helpers `member_role` / `can_read` / `can_write` (`owner` and `co_caregiver` write; `viewer` reads). The API/worker use the service role and bypass RLS.
- `conversations`, `inbound_messages`, `outbound_messages`: RLS on with no policies, i.e. service-role only.
- `reference_images.embedding` is `vector(1408)` with an HNSW cosine index. `match_reference_images` is a kNN scoped to ONE household's active medicines (never cross-household). `match_catalogue` is fuzzy `pg_trgm` over the global `catalogue_entries`.
- `core.sql` names `docs/diagrams/er.md` as the ER source of truth: change schema and ER diagram together.

## Docs layout

`docs/prd` (specs), `docs/design` (+ `mockups/`), `docs/research`, `docs/diagrams` (archify output), `docs/business` (local-only, gitignored PII: do not read or commit).
