import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { t } from "@pp/shared";
import { harness } from "./harness.js";

const ASHA = "919830012345";
type H = Awaited<ReturnType<typeof harness>>;
let h: H;

beforeEach(async () => {
  h = await harness(); // 2026-11-28 08:30 IST
});
afterEach(async () => h.close());

async function addTelma(lang: "en" | "hi" | "bn" = "en") {
  await h.onboard(ASHA, lang);
  await h.photo(ASHA, "default");
  const [confirm] = h.lastIds(ASHA);
  const medicineId = confirm!.split(":")[1]!;
  await h.tap(ASHA, confirm!);
  return medicineId;
}

describe("onboarding", () => {
  it("asks language, then consent, then creates the household", async () => {
    await h.text(ASHA, "hi");
    expect(h.lastIds(ASHA)).toEqual(["lang:en", "lang:hi", "lang:bn"]);
    await h.tap(ASHA, "lang:bn");
    expect(h.lastIds(ASHA)).toEqual(["consent:yes", "consent:no"]);
    expect(h.lastText(ASHA)).toContain("Patti Pehchaan");
    await h.tap(ASHA, "consent:yes");
    expect(h.lastText(ASHA)).toContain("সব তৈরি");
    const rows = await h.db.query<{ role: string; language: string; consent_state: string }>(
      "select m.role, m.language, p.consent_state from members m join patients p on p.household_id = m.household_id",
    );
    expect(rows).toEqual([{ role: "owner", language: "bn", consent_state: "accepted" }]);
    expect((await h.db.query("select * from consent_records")).length).toBe(1);
  });

  it("declining consent saves nothing", async () => {
    await h.text(ASHA, "hi");
    await h.tap(ASHA, "lang:en");
    await h.tap(ASHA, "consent:no");
    expect((await h.db.query("select * from households")).length).toBe(0);
  });

  it("dedupes Meta retries of the same message id", async () => {
    const raw = await import("../src/whatsapp/webhook.js");
    const body = JSON.stringify(raw.webhookBody(ASHA, { id: "dup-1", type: "text", text: { body: "hi" } }));
    const sig = raw.signBody(body, "test-app-secret");
    for (let i = 0; i < 3; i++) await h.app.request("/webhooks/whatsapp", { method: "POST", headers: { "x-hub-signature-256": sig }, body });
    await h.queue.drain();
    expect(h.wa.sent.filter((s) => s.to === ASHA).length).toBe(1);
  });

  it("rejects an unsigned webhook and verifies the GET challenge", async () => {
    const res = await h.app.request("/webhooks/whatsapp", { method: "POST", body: "{}" });
    expect(res.status).toBe(401);
    const ok = await h.app.request("/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=dev-verify-token&hub.challenge=42");
    expect(await ok.text()).toBe("42");
    const bad = await h.app.request("/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42");
    expect(bad.status).toBe(403);
  });
});

describe("Milestone 0: strip photo -> extraction -> reply -> rows", () => {
  it("creates a draft medicine, strip, reference image and extraction, then asks to confirm", async () => {
    await h.onboard(ASHA);
    await h.photo(ASHA, "default");
    const texts = h.wa.textsTo(ASHA);
    expect(texts.at(-2)).toContain("Reading");
    expect(h.lastText(ASHA)).toContain("Telma 40");
    expect(h.lastText(ASHA)).toContain("Batch 18240157");
    expect(h.lastText(ASHA)).toContain("Aug 2027");

    const [m] = await h.db.query<{ status: string; salts: string[]; strength: string }>("select status, salts, strength from medicines");
    expect(m).toEqual({ status: "draft", salts: ["Telmisartan"], strength: "40 mg" });
    const [s] = await h.db.query<{ batch: string; expiry_month: string; source: string }>("select batch, expiry_month::text as expiry_month, source from strips");
    expect(s).toEqual({ batch: "18240157", expiry_month: "2027-08-01", source: "caregiver_photo" });
    const [ri] = await h.db.query<{ r2_key: string; embedded: boolean }>("select r2_key, embedding is not null as embedded from reference_images");
    expect(ri!.r2_key).toMatch(/^households\/[0-9a-f-]{36}\/strips\/[0-9a-f-]{36}\.jpg$/);
    expect(ri!.r2_key).not.toContain(ASHA); // no phone numbers in object keys
    expect(h.store.objects.has(ri!.r2_key)).toBe(true);
    expect(ri!.embedded).toBe(true); // image.embed job ran
    expect((await h.db.query("select * from extractions")).length).toBe(1);
  });

  it("asks for a retake on a blurry photo and keeps no photo", async () => {
    await h.onboard(ASHA);
    await h.photo(ASHA, "blurry");
    expect(h.lastText(ASHA)).toMatch(/blurry|closer|steady/i);
    expect((await h.db.query("select * from medicines")).length).toBe(0);
    expect(h.store.objects.size).toBe(0);
    const [x] = await h.db.query<{ needs_retake_reason: string }>("select needs_retake_reason from extractions");
    expect(x!.needs_retake_reason).toBe("blurry");
  });

  it("lets the caregiver fix the expiry before confirming", async () => {
    await h.onboard(ASHA);
    await h.photo(ASHA, "default");
    const [, fix] = h.lastIds(ASHA);
    await h.tap(ASHA, fix!);
    await h.text(ASHA, "expiry 09/2027");
    expect(h.lastText(ASHA)).toContain("Sep 2027");
    const [s] = await h.db.query<{ e: string }>("select expiry_month::text as e from strips");
    expect(s!.e).toBe("2027-09-01");
  });

  it("enforces the free plan's 3 medicines", async () => {
    await h.onboard(ASHA);
    for (let i = 0; i < 3; i++) {
      await h.photo(ASHA, "default", undefined, String(i));
      await h.tap(ASHA, h.lastIds(ASHA)[0]!);
    }
    await h.photo(ASHA, "dolo");
    expect(h.lastText(ASHA)).toContain("₹149");
  });
});

describe("schedule and reminders", () => {
  it("saves the caregiver's schedule, reminds at the slot, and records Taken", async () => {
    const medicineId = await addTelma();
    expect(h.lastIds(ASHA)).toContain(`slots:${medicineId}:morning,night`);
    await h.pick(ASHA, `slots:${medicineId}:morning,night`);
    expect(h.lastIds(ASHA)).toEqual([`food:${medicineId}:morning,night:before`, `food:${medicineId}:morning,night:after`, `food:${medicineId}:morning,night:any`]);
    await h.tap(ASHA, `food:${medicineId}:morning,night:after`);
    expect(h.lastText(ASHA)).toContain("Morning and Night, After food");

    // 08:30 IST now: today's 08:00 slot already passed, so only the 21:00 dose exists.
    const doses = await h.db.query<{ slot: string; at: string }>("select slot, scheduled_for::text as at from dose_events");
    expect(doses).toEqual([{ slot: "night", at: "2026-11-28 15:30:00+00" }]);

    h.setNow("2026-11-28T15:31:00Z");
    await h.queue.drain();
    const msg = h.wa.last(ASHA)!;
    expect(msg.kind).toBe("buttons"); // inside the 24 h window -> interactive, not a template
    expect(h.lastText(ASHA)).toContain("Night medicines for Asha");
    expect(h.lastText(ASHA)).toContain("Telma 40 (After food)");

    await h.tap(ASHA, h.lastIds(ASHA)[0]!);
    expect(h.lastText(ASHA)).toContain("Noted");
    const [d] = await h.db.query<{ status: string; channel: string }>("select status, channel from dose_events");
    expect(d).toEqual({ status: "taken", channel: "whatsapp" });
  });

  it("uses the approved template outside the 24 h window", async () => {
    const medicineId = await addTelma();
    await h.pick(ASHA, `slots:${medicineId}:night`);
    await h.tap(ASHA, `food:${medicineId}:night:any`);
    // Next day: expand_day creates tomorrow's dose; reminder fires > 24 h after Asha last wrote.
    h.setNow("2026-11-29T18:35:00Z"); // 00:05 IST on 30 Nov: the daily expand job
    await h.queue.send("dose.expand_day", {});
    await h.queue.drain(["dose.expand_day"]);
    h.setNow("2026-11-30T15:31:00Z");
    await h.queue.drain();
    const msg = h.wa.last(ASHA)!;
    expect(msg.kind).toBe("template");
    if (msg.kind === "template") {
      expect(msg.name).toBe("dose_reminder");
      expect(msg.bodyParams.every((p) => !p.includes("\n"))).toBe(true);
      expect(msg.quickReplyPayloads?.[0]).toMatch(/^dose:taken:/);
    }
    // Yesterday's unanswered 21:00 dose was closed as missed.
    const statuses = (await h.db.query<{ status: string }>("select status from dose_events order by scheduled_for")).map((r) => r.status);
    expect(statuses[0]).toBe("missed");
  });

  it("👍 confirms the latest open dose group", async () => {
    const medicineId = await addTelma();
    await h.pick(ASHA, `slots:${medicineId}:night`);
    await h.tap(ASHA, `food:${medicineId}:night:after`);
    h.setNow("2026-11-28T15:40:00Z");
    await h.text(ASHA, "👍");
    const [d] = await h.db.query<{ status: string }>("select status from dose_events");
    expect(d!.status).toBe("taken");
  });

  it("STOP silences reminders; START turns them back on", async () => {
    const medicineId = await addTelma();
    await h.pick(ASHA, `slots:${medicineId}:night`);
    await h.tap(ASHA, `food:${medicineId}:night:after`);
    await h.text(ASHA, "STOP");
    const before = h.wa.sent.length;
    h.setNow("2026-11-28T15:31:00Z");
    await h.queue.drain();
    expect(h.wa.sent.length).toBe(before);
    await h.text(ASHA, "start");
    expect(h.lastText(ASHA)).toContain("back on");
  });
});

describe("label request", () => {
  const jobs = () => h.db.query<{ status: string; medicine_ids: string[]; copies: Record<string, number>; language: string }>("select status, medicine_ids, copies, language from label_jobs");

  async function schedule(lang: "en" | "hi" | "bn" = "en") {
    const medicineId = await addTelma(lang);
    await h.pick(ASHA, `slots:${medicineId}:night`);
    await h.tap(ASHA, `food:${medicineId}:night:after`);
    return medicineId;
  }

  it("tapping Print labels after a schedule queues one job (10 copies when pieces unknown)", async () => {
    const medicineId = await schedule();
    const ids = h.lastIds(ASHA);
    expect(ids).toHaveLength(1);
    expect(ids[0]).toMatch(/^labels:/);
    await h.tap(ASHA, ids[0]!);
    expect(h.wa.textsTo(ASHA)).toContain(t("en", "labels_queued")); // ack, then the document
    expect(h.wa.last(ASHA)!.kind).toBe("document");
    const rows = await jobs();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.medicine_ids).toEqual([medicineId]);
    expect(rows[0]!.copies).toEqual({ [medicineId]: 10 });
  });

  it("uses the strip's pieces_count as copies", async () => {
    const medicineId = await schedule();
    await h.db.query("update strips set pieces_count = 14");
    await h.text(ASHA, "labels");
    expect((await jobs())[0]!.copies).toEqual({ [medicineId]: 14 });
  });

  it.each([
    ["en", "labels"],
    ["hi", "लेबल"],
    ["bn", "লেবেল"],
  ] as const)("keyword %s queues a job and acks in that language", async (lang, word) => {
    await schedule(lang);
    await h.text(ASHA, word);
    expect((await jobs())).toHaveLength(1);
    expect((await jobs())[0]!.language).toBe(lang);
    expect(h.wa.textsTo(ASHA)).toContain(t(lang, "labels_queued"));
  });

  it("says so when there is nothing to label", async () => {
    await h.onboard(ASHA);
    await h.text(ASHA, "labels");
    expect(await jobs()).toHaveLength(0);
    expect(h.lastText(ASHA)).toBe(t("en", "labels_none"));
  });
});

describe("identification (closed set, never guesses)", () => {
  it("answers when the piece matches a photographed strip", async () => {
    const medicineId = await addTelma();
    await h.pick(ASHA, `slots:${medicineId}:night`);
    await h.tap(ASHA, `food:${medicineId}:night:after`);
    await h.text(ASHA, "what is this");
    expect(h.lastText(ASHA)).toContain("photo of the piece");
    await h.photo(ASHA, "default"); // same bytes -> cosine 1.0, single candidate -> margin 1.0
    expect(h.lastText(ASHA)).toContain("This looks like Telma 40");
    expect(h.lastText(ASHA)).toContain("Night");
    const [r] = await h.db.query<{ decision: string }>("select decision from identification_requests");
    expect(r!.decision).toBe("answer");
  });

  it("says ask your chemist when the cabinet is empty", async () => {
    await h.onboard(ASHA);
    await h.photo(ASHA, "default", "what is this");
    expect(h.lastText(ASHA)).toContain("chemist");
    expect((await h.db.query("select * from medicines")).length).toBe(0);
  });

  it("does not answer for two near-identical candidates (margin rule)", async () => {
    await h.onboard(ASHA);
    for (const extra of ["a", "b"]) {
      await h.photo(ASHA, "default", undefined, extra);
      await h.tap(ASHA, h.lastIds(ASHA)[0]!);
      await h.pick(ASHA, h.lastIds(ASHA).at(-1)!); // "Not now"
    }
    await h.photo(ASHA, "default", "what is this", "a");
    expect(h.lastText(ASHA)).not.toContain("This looks like");
    const [r] = await h.db.query<{ decision: string }>("select decision from identification_requests");
    expect(r!.decision).toBe("ask_chemist");
  });
});

describe("alerts", () => {
  it("warns at capture and in the daily scan when a strip is expired, once", async () => {
    await h.onboard(ASHA);
    await h.photo(ASHA, "expired");
    expect(h.lastText(ASHA)).toContain("expired at the end of Mar 2026");
    await h.tap(ASHA, h.lastIds(ASHA)[0]!); // confirm
    await h.queue.send("alerts.expiry_scan", {});
    await h.queue.drain();
    await h.queue.send("alerts.expiry_scan", {});
    await h.queue.drain();
    const alerts = await h.db.query<{ type: string; state: string }>("select type, state from alerts");
    expect(alerts).toEqual([{ type: "expired", state: "sent" }]);
  });
});
