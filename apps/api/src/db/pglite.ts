import { PGlite, type Transaction } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { vector } from "@electric-sql/pglite-pgvector";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Db } from "./db.js";

const here = dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = join(here, "../../../../supabase/migrations");

/** What Supabase provides out of the box and PGlite lacks: auth.uid() and the API roles. */
const SUPABASE_SHIM = `
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
`;
const SUPABASE_GRANTS = `
grant usage on schema public, auth to authenticated, anon, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
`;

type Q = PGlite | Transaction;

function wrap(q: Q, root: PGlite): Db {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await q.query<T>(text, params)).rows;
    },
    async tx<T>(fn: (db: Db) => Promise<T>) {
      if (q !== root) return fn(wrap(q, root));
      return root.transaction((t) => fn(wrap(t, root)));
    },
    async close() {
      await root.close();
    },
  };
}

export async function applyMigrations(exec: (sql: string) => Promise<unknown>, dir = MIGRATIONS_DIR): Promise<string[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) await exec(await readFile(join(dir, f), "utf8"));
  return files;
}

/** In-memory (dataDir undefined) or on-disk PGlite with all migrations applied. */
export async function pgliteDb(dataDir?: string): Promise<{ db: Db; raw: PGlite }> {
  const raw = await PGlite.create({ dataDir, extensions: { vector, pg_trgm } });
  const fresh = (await raw.query<{ n: number }>(
    "select count(*)::int as n from information_schema.tables where table_schema='public' and table_name='households'",
  )).rows[0]?.n === 0;
  if (fresh) {
    await raw.exec(SUPABASE_SHIM);
    await applyMigrations((sql) => raw.exec(sql));
    await raw.exec(SUPABASE_GRANTS);
  }
  return { db: wrap(raw, raw), raw };
}
