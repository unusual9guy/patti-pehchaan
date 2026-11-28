/** Minimal SQL interface so one repo runs on Supabase Postgres (postgres.js) and on PGlite (tests, local dev). */
export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** Postgres array literal for text[] params: always cast with ::text[]. */
export function pgTextArray(values: string[]): string {
  return "{" + values.map((v) => '"' + v.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"').join(",") + "}";
}

/** pgvector literal: cast with ::vector. */
export function pgVector(values: number[]): string {
  return "[" + values.map((v) => (Number.isFinite(v) ? v : 0)).join(",") + "]";
}
