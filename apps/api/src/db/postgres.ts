import postgres from "postgres";
import type { Db } from "./db.js";

type Sql = postgres.Sql | postgres.TransactionSql;

function wrap(sql: Sql, root: postgres.Sql): Db {
  return {
    async query<T>(text: string, params: unknown[] = []) {
      return (await sql.unsafe(text, params as postgres.ParameterOrJSON<never>[])) as unknown as T[];
    },
    async tx<T>(fn: (db: Db) => Promise<T>) {
      if (sql !== root) return fn(wrap(sql, root)); // already inside a transaction
      return (await root.begin((t) => fn(wrap(t, root)))) as T;
    },
    async close() {
      await root.end({ timeout: 5 });
    },
  };
}

/** Supabase: use the pooled connection string (port 6543) with prepare:false. */
export function postgresDb(url: string): Db {
  const root = postgres(url, { prepare: false, max: 10, idle_timeout: 20, connect_timeout: 10 });
  return wrap(root, root);
}
