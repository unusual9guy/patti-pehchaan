import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { pgliteDb } from "../src/db/pglite.js";
import { Repo } from "../src/repo.js";

/** Row-level security as Supabase applies it: role `authenticated`, auth.uid() from the JWT `sub`. */
let raw: PGlite;
let repo: Repo;
const UID_A = "00000000-0000-0000-0000-00000000000a";
const UID_B = "00000000-0000-0000-0000-00000000000b";

beforeAll(async () => {
  const p = await pgliteDb();
  raw = p.raw;
  repo = new Repo(p.db);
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

  it("label_jobs: non-member reads nothing, viewer cannot insert, repo filters by household", async () => {
    const H1 = "10000000-0000-0000-0000-000000000001";
    const H2 = "10000000-0000-0000-0000-000000000002";
    const P1 = "20000000-0000-0000-0000-000000000001";
    const job = await repo.createLabelJob({ householdId: H1, patientId: P1, medicineIds: [], copies: { a: 2 }, language: "en", requestedByMemberId: null });
    expect(job.status).toBe("queued");
    expect(await as(UID_B, "select * from label_jobs")).toEqual([]);
    expect(await as(UID_A, "select id from label_jobs")).toHaveLength(1);
    await expect(
      as(UID_B, `insert into label_jobs (household_id, patient_id, language) values ('${H2}', '20000000-0000-0000-0000-000000000002', 'en')`),
    ).rejects.toThrow(/row-level security/);
    // wrong household cannot update
    expect(await repo.setLabelJobStatus(H2, job.id, "rendered", { r2Key: "k" })).toBe(false);
    expect(await repo.setLabelJobStatus(H1, job.id, "rendered", { r2Key: `households/${H1}/labels/${job.id}.pdf` })).toBe(true);
    expect((await as<{ status: string }>(UID_A, "select status from label_jobs"))[0]?.status).toBe("rendered");
  });

  it("qr_tokens: members read their household only, no public access", async () => {
    const H1 = "10000000-0000-0000-0000-000000000001";
    const med = (await raw.query<{ id: string }>(`select id from medicines where household_id = '${H1}'`)).rows[0]!.id;
    await repo.mintQrToken(H1, med);
    expect(await as(UID_A, "select id from qr_tokens")).toHaveLength(1);
    expect(await as(UID_B, "select id from qr_tokens")).toEqual([]);
    await expect(as(UID_B, `insert into qr_tokens (household_id, medicine_id, token) values ('${H1}', '${med}', 'x')`)).rejects.toThrow(/row-level security/);
    expect((await raw.query<{ n: number }>(`select count(*)::int n from pg_policies where tablename = 'qr_tokens' and 'public' = any(roles)`)).rows[0]?.n).toBe(0);
  });
});
