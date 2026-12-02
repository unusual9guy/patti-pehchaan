import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { pgliteDb } from "../src/db/pglite.js";

/** Row-level security as Supabase applies it: role `authenticated`, auth.uid() from the JWT `sub`. */
let raw: PGlite;
const UID_A = "00000000-0000-0000-0000-00000000000a";
const UID_B = "00000000-0000-0000-0000-00000000000b";

beforeAll(async () => {
  raw = (await pgliteDb()).raw;
  await raw.exec(`
    insert into households (id, name) values ('10000000-0000-0000-0000-000000000001', 'A'), ('10000000-0000-0000-0000-000000000002', 'B');
    insert into members (household_id, user_id, phone, role) values
      ('10000000-0000-0000-0000-000000000001', '${UID_A}', '911', 'owner'),
      ('10000000-0000-0000-0000-000000000002', '${UID_B}', '912', 'viewer');
    insert into patients (id, household_id, name) values
      ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Nani'),
      ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Dadi');
    insert into medicines (household_id, patient_id, display_name) values
      ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Telma 40'),
      ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'Dolo-650');
    insert into catalogue_entries (generic_name, source, source_ref, review_state) values
      ('Paracetamol 500 mg', 'jan_aushadhi', 'T1', 'seeded'), ('Mystery', 'user', 'U1', 'user_proposed');
    insert into conversations (phone, state) values ('911', 'idle');
  `);
});
afterAll(async () => raw.close());

async function as<T>(uid: string, sql: string): Promise<T[]> {
  return raw.transaction(async (tx) => {
    await tx.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', '${uid}', true);`);
    return (await tx.query<T>(sql)).rows;
  });
}

describe("RLS", () => {
  it("a member sees only their own household's rows", async () => {
    expect((await as<{ display_name: string }>(UID_A, "select display_name from medicines")).map((r) => r.display_name)).toEqual(["Telma 40"]);
    expect((await as<{ name: string }>(UID_B, "select name from patients")).map((r) => r.name)).toEqual(["Dadi"]);
  });

  it("a viewer cannot write", async () => {
    await expect(as(UID_B, "update medicines set display_name = 'x' returning id")).resolves.toEqual([]);
    await expect(
      as(UID_B, "insert into medicines (household_id, patient_id, display_name) values ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'x')"),
    ).rejects.toThrow(/row-level security/);
  });

  it("an owner cannot write into another household", async () => {
    await expect(
      as(UID_A, "insert into medicines (household_id, patient_id, display_name) values ('10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 'x')"),
    ).rejects.toThrow(/row-level security/);
  });

  it("server-only tables are invisible to app users; catalogue shows only reviewed rows", async () => {
    expect(await as(UID_A, "select * from conversations")).toEqual([]);
    expect((await as<{ generic_name: string }>(UID_A, "select generic_name from catalogue_entries")).map((r) => r.generic_name)).toEqual(["Paracetamol 500 mg"]);
  });
});
