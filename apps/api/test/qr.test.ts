import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { pgliteDb } from "../src/db/pglite.js";
import { Repo } from "../src/repo.js";
import { t } from "@pp/shared";
import { harness } from "./harness.js";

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

describe("GET /q/:token", () => {
  const HH = "10000000-0000-0000-0000-0000000000a1";
  const PP = "20000000-0000-0000-0000-0000000000a1";
  const MM = "30000000-0000-0000-0000-0000000000a1";
  const MX = "30000000-0000-0000-0000-0000000000a2";
  let h: Awaited<ReturnType<typeof harness>>;
  let token: string;

  beforeAll(async () => {
    h = await harness();
    await h.raw.exec(`
      insert into households (id, name) values ('${HH}', 'Sharma household');
      insert into patients (id, household_id, name, phone, language) values ('${PP}', '${HH}', 'Nani Devi', '919876543210', 'hi');
      insert into medicines (id, household_id, patient_id, display_name, strength, status, purpose_label) values
        ('${MM}', '${HH}', '${PP}', 'Telma 40', '40 mg', 'active', '{"en":"Blood pressure","hi":"ब्लड प्रेशर"}'),
        ('${MX}', '${HH}', '${PP}', '<script>alert(1)</script>', null, 'active', null);
      insert into strips (household_id, medicine_id, expiry_month, source) values ('${HH}', '${MM}', '2027-06-01', 'manual');
      insert into schedules (household_id, medicine_id, slots, start_date) values
        ('${HH}', '${MM}', '[{"slot":"morning","food":"after","quantity":2}]', '2026-11-01');
    `);
    token = await h.d.repo.mintQrToken(HH, MM);
  });
  afterAll(async () => h.close());

  it("live token: 200 HTML with name and schedule from the schedules row, in the patient language", async () => {
    const res = await h.app.request(`/q/${token}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain("Telma 40 40 mg");
    expect(html).toContain('lang="hi"');
    expect(html).toContain("ब्लड प्रेशर");
    expect(html).toContain("सुबह");
    expect(html).toContain("हर बार 2");
    expect(html).toContain("06/2027");
    expect(html).toContain("केमिस्ट");
  });

  it("shows no phone, patient name, household id or uuid", async () => {
    const html = await (await h.app.request(`/q/${token}`)).text();
    for (const s of ["919876543210", "9876543210", "Nani", "Sharma", HH, PP, MM]) expect(html).not.toContain(s);
    expect(html).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it("unknown and revoked tokens give the same 404 body, with the privacy headers", async () => {
    const t2 = await h.d.repo.mintQrToken(HH, MX);
    await h.d.repo.revokeQrTokens(HH, MX);
    const a = await h.app.request("/q/nope");
    const b = await h.app.request(`/q/${t2}`);
    expect(a.status).toBe(404);
    expect(b.status).toBe(404);
    expect(await a.text()).toBe(await b.text());
    expect(b.headers.get("x-robots-tag")).toBe("noindex");
    expect(b.headers.get("cache-control")).toBe("no-store");
  });

  it("answers 503 with the privacy headers when the database fails", async () => {
    const orig = h.d.repo.qrPage;
    h.d.repo.qrPage = async () => {
      throw new Error("db down");
    };
    try {
      const res = await h.app.request(`/q/${token}`);
      expect(res.status).toBe(503);
      expect(res.headers.get("x-robots-tag")).toBe("noindex");
      expect(res.headers.get("cache-control")).toBe("no-store");
      const body = await res.text();
      expect(body).toContain(t("en", "qr_unavailable"));
      expect(body).not.toContain("db down");
    } finally {
      h.d.repo.qrPage = orig;
    }
  });

  it("escapes HTML in the medicine name", async () => {
    const t = await h.d.repo.mintQrToken(HH, MX);
    const html = await (await h.app.request(`/q/${t}`)).text();
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});
