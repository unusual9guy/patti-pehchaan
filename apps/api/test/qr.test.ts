import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { pgliteDb } from "../src/db/pglite.js";
import { Repo } from "../src/repo.js";

let raw: PGlite;
let repo: Repo;
const H1 = "10000000-0000-0000-0000-000000000001";
const H2 = "10000000-0000-0000-0000-000000000002";
const P1 = "20000000-0000-0000-0000-000000000001";
const M1 = "30000000-0000-0000-0000-000000000001";
const M2 = "30000000-0000-0000-0000-000000000002";

beforeAll(async () => {
  const p = await pgliteDb();
  raw = p.raw;
  repo = new Repo(p.db);
  await raw.exec(`
    insert into households (id, name) values ('${H1}', 'A'), ('${H2}', 'B');
    insert into patients (id, household_id, name) values ('${P1}', '${H1}', 'Nani');
    insert into medicines (id, household_id, patient_id, display_name, status) values
      ('${M1}', '${H1}', '${P1}', 'Telma 40', 'active'),
      ('${M2}', '${H1}', '${P1}', 'Dolo-650', 'active');
  `);
});
afterAll(async () => raw.close());

describe("qr tokens", () => {
  it("mints an opaque base64url token of 16 random bytes and reuses the live one", async () => {
    const t = await repo.mintQrToken(H1, M1);
    expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(t).not.toContain(M1);
    expect(await repo.mintQrToken(H1, M1)).toBe(t);
    expect(await repo.mintQrToken(H1, M2)).not.toBe(t);
  });

  it("resolves to the medicine and returns no ids", async () => {
    const t = await repo.mintQrToken(H1, M1);
    const r = await repo.resolveQrToken(t);
    expect(r).not.toBeNull();
    expect(r?.displayName).toBe("Telma 40");
    expect(JSON.stringify(r)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("returns null for unknown, revoked, and stopped medicines", async () => {
    expect(await repo.resolveQrToken("nope")).toBeNull();
    const t = await repo.mintQrToken(H1, M2);
    expect(await repo.resolveQrToken(t)).not.toBeNull();
    await raw.exec(`update medicines set status = 'stopped' where id = '${M2}'`);
    expect(await repo.resolveQrToken(t)).toBeNull();
    await raw.exec(`update medicines set status = 'active' where id = '${M2}'`);
    expect(await repo.resolveQrToken(t)).not.toBeNull();
  });

  it("revokeQrTokens filters by household; a new mint after revoke is a new token", async () => {
    const t = await repo.mintQrToken(H1, M1);
    expect(await repo.revokeQrTokens(H2, M1)).toBe(0);
    expect(await repo.resolveQrToken(t)).not.toBeNull();
    expect(await repo.revokeQrTokens(H1, M1)).toBe(1);
    expect(await repo.resolveQrToken(t)).toBeNull();
    expect(await repo.mintQrToken(H1, M1)).not.toBe(t);
  });
});
