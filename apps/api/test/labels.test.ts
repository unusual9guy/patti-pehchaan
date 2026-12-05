import { renderLabelSheetHtml, type LabelModel } from "@pp/shared";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { FakeMl } from "../src/adapters/ml-fake.js";
import { FakePdf } from "../src/adapters/pdf-fake.js";
import { JOB_POLICY, MemoryQueue } from "../src/adapters/queue.js";
import { MemoryStore } from "../src/adapters/storage.js";
import { toGraphPayload } from "../src/adapters/whatsapp-cloud.js";
import { FakeWhatsApp } from "../src/adapters/whatsapp-fake.js";
import { loadConfig } from "../src/config.js";
import type { Deps, Log } from "../src/context.js";
import { pgliteDb } from "../src/db/pglite.js";
import { registerWorkers } from "../src/jobs/register.js";
import { JOBS, type PdfRenderer } from "../src/ports.js";
import { Repo } from "../src/repo.js";

/** The QR drawing the sheet renderer produces for a payload, so tests can tell which URL a label encodes. */
function qrFor(payload: string): string {
  const m = { title: "x", purpose: "", slots: [], frequencyText: null, noScheduleText: null, expiry: null, expired: false, expiredText: null, qrPayload: payload } as unknown as LabelModel;
  return renderLabelSheetHtml([m], [1]).match(/<svg class="qr".*?<\/svg>/s)![0];
}

const PHONE = "919812345678";
const OTHER = "919800000001";

async function setup(pdf: PdfRenderer = new FakePdf()) {
  const now = new Date("2026-12-05T04:00:00Z");
  const clock = { now: () => now };
  const { db } = await pgliteDb();
  const logs: string[] = [];
  const log: Log = { info: (m, e) => void logs.push(m + JSON.stringify(e ?? {})), warn: (m, e) => void logs.push(m + JSON.stringify(e ?? {})), error: (m, e) => void logs.push(m + JSON.stringify(e ?? {})) };
  const wa = new FakeWhatsApp();
  const store = new MemoryStore();
  const queue = new MemoryQueue(clock.now);
  const repo = new Repo(db);
  const d: Deps = { config: loadConfig({ APP_ENV: "test" } as NodeJS.ProcessEnv), repo, wa, ml: new FakeMl(), store, queue, clock, log, pdf };
  await registerWorkers(d, { schedules: false });

  async function household(phone: string, meds: { name: string; status: "active" | "stopped" }[]) {
    const h = await repo.createHousehold({ phone, displayName: "Asha", language: "en", consentVersion: "v1" });
    const ids: string[] = [];
    for (const m of meds) {
      const [r] = await db.query<{ id: string }>(
        "insert into public.medicines (household_id, patient_id, display_name, strength, status) values ($1, $2, $3, '40 mg', $4) returning id",
        [h.householdId, h.patientId, m.name, m.status],
      );
      ids.push(r!.id);
      await db.query("insert into public.strips (household_id, medicine_id, expiry_month, source) values ($1, $2, '2027-08-01', 'manual')", [h.householdId, r!.id]);
      await db.query(
        "insert into public.schedules (household_id, medicine_id, slots, start_date) values ($1, $2, $3::jsonb, '2026-12-01')",
        [h.householdId, r!.id, JSON.stringify([{ slot: "morning", food: "after", quantity: 1 }])],
      );
    }
    return { ...h, ids };
  }
  const job = (h: { householdId: string; patientId: string; memberId: string }, medicineIds: string[] = []) =>
    repo.createLabelJob({ householdId: h.householdId, patientId: h.patientId, medicineIds, copies: {}, language: "en", requestedByMemberId: h.memberId });
  const status = async (id: string) => (await db.query<{ status: string; error: string | null; r2_key: string | null }>("select status, error, r2_key from public.label_jobs where id = $1", [id]))[0]!;

  return { d, db, wa, store, queue, repo, logs, household, job, status, pdf };
}

describe("label.render", () => {
  let close: (() => Promise<void>) | undefined;
  afterEach(async () => {
    await close?.();
    close = undefined;
  });

  it("renders, stores under households/<id>/labels/ and sends one WhatsApp document", async () => {
    const s = await setup();
    close = () => s.db.close();
    const hh = await s.household(PHONE, [{ name: "Telma", status: "active" }, { name: "Glycomet", status: "active" }]);
    const j = await s.job(hh);
    await s.queue.send(JOBS.labelRender, { householdId: hh.householdId, jobId: j.id });
    await s.queue.drain();

    const row = await s.status(j.id);
    expect(row.status).toBe("sent");
    expect(row.r2_key).toBe(`households/${hh.householdId}/labels/${j.id}.pdf`);
    expect(s.store.objects.get(row.r2_key!)?.mimeType).toBe("application/pdf");
    const docs = s.wa.sent.filter((x) => x.msg.kind === "document");
    expect(docs).toHaveLength(1);
    expect(docs[0]!.to).toBe(PHONE);
    expect(docs[0]!.msg).toMatchObject({ kind: "document", filename: "pehchaan-labels.pdf", url: `memory://${row.r2_key}` });
    const out = await s.db.query<{ kind: string }>("select kind from public.outbound_messages where household_id = $1", [hh.householdId]);
    expect(out.map((o) => o.kind)).toEqual(["document"]);
    expect(JOB_POLICY[JOBS.labelRender].retryLimit).toBeGreaterThan(0);
  });

  it("includes only this household's active medicines", async () => {
    const s = await setup();
    close = () => s.db.close();
    const a = await s.household(PHONE, [{ name: "Telma", status: "active" }, { name: "Stopped-One", status: "stopped" }]);
    await s.household(OTHER, [{ name: "OtherHouseholdDrug", status: "active" }]);
    // job names a stopped medicine of its own household; it must still be left out
    const j = await s.job(a, a.ids);
    await s.queue.send(JOBS.labelRender, { householdId: a.householdId, jobId: j.id });
    await s.queue.drain();

    const html = (s.pdf as FakePdf).rendered.join("");
    expect(html).toContain("Telma");
    expect(html).not.toContain("Stopped-One");
    expect(html).not.toContain("OtherHouseholdDrug");
  });

  it("does not run a job under another household's id", async () => {
    const s = await setup();
    close = () => s.db.close();
    const a = await s.household(PHONE, [{ name: "Telma", status: "active" }]);
    const b = await s.household(OTHER, [{ name: "Other", status: "active" }]);
    const j = await s.job(a);
    await s.queue.send(JOBS.labelRender, { householdId: b.householdId, jobId: j.id });
    await s.queue.drain();
    expect((await s.status(j.id)).status).toBe("queued");
    expect(s.wa.sent).toHaveLength(0);
  });

  it("render failure sets failed + error and rethrows so the queue retries; logs hold last 4 digits only", async () => {
    const s = await setup({ render: async () => { throw new Error("chromium crashed"); } });
    close = () => s.db.close();
    const hh = await s.household(PHONE, [{ name: "Telma", status: "active" }]);
    const j = await s.job(hh);
    await s.queue.send(JOBS.labelRender, { householdId: hh.householdId, jobId: j.id });
    await expect(s.queue.drain()).rejects.toThrow("chromium crashed");
    const row = await s.status(j.id);
    expect(row.status).toBe("failed");
    expect(row.error).toContain("chromium crashed");
    expect(s.logs.join("\n")).not.toContain(PHONE);
  });

  it("send failure sets failed with error and rethrows; logs hold last 4 digits only", async () => {
    const s = await setup();
    close = () => s.db.close();
    s.wa.send = async () => { throw new Error("graph 500"); };
    const hh = await s.household(PHONE, [{ name: "Telma", status: "active" }]);
    const j = await s.job(hh);
    await s.queue.send(JOBS.labelRender, { householdId: hh.householdId, jobId: j.id });
    await expect(s.queue.drain()).rejects.toThrow();
    const row = await s.status(j.id);
    expect(row.status).toBe("failed");
    expect(row.error).toBeTruthy();
    const all = s.logs.join("\n");
    expect(all).not.toContain(PHONE);
    expect(all).toContain("5678");
  });

  it("puts one QR per medicine on the sheet; each URL holds only the token and resolves to 200", async () => {
    const s = await setup();
    close = () => s.db.close();
    const hh = await s.household(PHONE, [{ name: "Telma", status: "active" }, { name: "Glycomet", status: "active" }]);
    const j = await s.job(hh);
    await s.queue.send(JOBS.labelRender, { householdId: hh.householdId, jobId: j.id });
    await s.queue.drain();

    const html = (s.pdf as FakePdf).rendered.join("");
    expect(html.match(/<svg class="qr"/g)).toHaveLength(2);
    const app = createApp(s.d);
    const toks = await s.db.query<{ token: string }>("select token from public.qr_tokens where household_id = $1", [hh.householdId]);
    expect(toks).toHaveLength(2);
    const base = s.d.config.PUBLIC_BASE_URL.replace(/\/+$/, "");
    for (const t of toks) {
      expect(t.token).not.toContain(hh.householdId);
      expect((await app.request(`/q/${t.token}`)).status).toBe(200);
      const url = `${base}/q/${t.token}`;
      expect(html).toContain(qrFor(url)); // the drawn QR encodes exactly this URL
      expect(url).not.toContain(hh.householdId);
      expect(url).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
    }
    for (const id of hh.ids) expect(html).not.toContain(qrFor(`${base}/m/${id}`));
  });

  it("reprint reuses the URL; after revoke a reprint mints a new one and the old gives 404", async () => {
    const s = await setup();
    close = () => s.db.close();
    const hh = await s.household(PHONE, [{ name: "Telma", status: "active" }]);
    const run = async () => {
      const j = await s.job(hh);
      await s.queue.send(JOBS.labelRender, { householdId: hh.householdId, jobId: j.id });
      await s.queue.drain();
    };
    const live = async () => (await s.db.query<{ token: string }>("select token from public.qr_tokens where household_id = $1 and revoked_at is null", [hh.householdId])).map((r) => r.token);
    await run();
    const first = await live();
    await run();
    expect(await live()).toEqual(first);

    await s.repo.revokeQrTokens(hh.householdId, hh.ids[0]!);
    await run();
    const second = await live();
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
    const app = createApp(s.d);
    expect((await app.request(`/q/${first[0]}`)).status).toBe(404);
    expect((await app.request(`/q/${second[0]}`)).status).toBe(200);
  });

  it("maps a document to the Graph API payload", () => {
    expect(toGraphPayload("91x", { kind: "document", url: "https://r2/x.pdf", filename: "pehchaan-labels.pdf" })).toMatchObject({
      type: "document",
      document: { link: "https://r2/x.pdf", filename: "pehchaan-labels.pdf" },
    });
  });
});
