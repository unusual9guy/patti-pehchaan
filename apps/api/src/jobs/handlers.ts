import {
  ACTION,
  addDays,
  dosesPerDay,
  daysOfStock,
  expiryAlertFor,
  foodLabel,
  formatExpiry,
  inQuietHours,
  label,
  localDate,
  localTime,
  needsRefill,
  slotLabel,
  t,
  zonedToUtc,
  type Frequency,
  type Language,
  type ScheduleSlot,
} from "@pp/shared";
import { z } from "zod";
import { notify, type Deps } from "../context.js";
import { JOBS } from "../ports.js";
import type { DoseGroupRow } from "../repo.js";

const Embed = z.object({ referenceImageId: z.string().uuid() });
const DoseJob = z.object({ patientId: z.string().uuid(), scheduledFor: z.string(), snooze: z.boolean().optional() });

/** image.embed: reference photo -> 1408-d vector -> reference_images.embedding (enables identification). */
export async function embedJob(d: Deps, data: unknown) {
  const { referenceImageId } = Embed.parse(data);
  const ri = await d.repo.referenceImage(referenceImageId);
  if (!ri) return;
  const bytes = await d.store.get(ri.r2_key);
  const { embedding } = await d.ml.embed({ bytes, mimeType: ri.mime_type, viewHint: "front" });
  await d.repo.setEmbedding(ri.id, embedding);
}

const lineFor = (lang: Language, g: DoseGroupRow) => `• ${g.display_name}${g.quantity > 1 ? ` ×${g.quantity}` : ""} (${foodLabel(lang, g.food)})`;
const isOpen = (g: DoseGroupRow) => g.status === "pending" || g.status === "snoozed";

/**
 * reminder.send: one message per patient per slot time. Skips if already confirmed, the patient has
 * no WhatsApp, consent isn't accepted or they sent STOP. Quiet hours defer to the end of quiet hours.
 */
export async function reminderJob(d: Deps, data: unknown) {
  const j = DoseJob.parse(data);
  const p = await d.repo.patient(j.patientId);
  if (!p?.phone || p.consent_state !== "accepted" || (await d.repo.conversationStopped(p.phone))) return;
  const group = (await d.repo.doseGroupAt(p.id, new Date(j.scheduledFor))).filter(isOpen);
  if (!group.length) return;

  const now = d.clock.now();
  if (inQuietHours(localTime(now, p.timezone), p.quiet_hours)) {
    let at = zonedToUtc(localDate(now, p.timezone), p.quiet_hours.end, p.timezone);
    if (at <= now) at = zonedToUtc(addDays(localDate(now, p.timezone), 1), p.quiet_hours.end, p.timezone);
    await d.queue.send(JOBS.reminder, j, { startAfter: at, singletonKey: `rem-quiet:${p.id}:${j.scheduledFor}` });
    return;
  }

  const lang = p.language;
  const first = group[0]!;
  const slot = slotLabel(lang, first.slot);
  const list = group.map((g) => lineFor(lang, g)).join("\n");
  const ids = { taken: ACTION.dose("taken", first.dose_event_id), later: ACTION.dose("later", first.dose_event_id), skip: ACTION.dose("skip", first.dose_event_id) };
  await notify(d, {
    to: p.phone,
    householdId: p.household_id,
    language: lang,
    template: "dose_reminder",
    params: { slot, patient: p.name, list },
    quickReplies: [ids.taken, ids.later, ids.skip],
    session: {
      kind: "buttons",
      body: t(lang, "reminder", { slot, patient: p.name, list }),
      buttons: [
        { id: ids.taken, title: label(lang, "btn_taken") },
        { id: ids.later, title: label(lang, "btn_later") },
        { id: ids.skip, title: label(lang, "btn_skip") },
      ],
    },
  });
}

/** dose.escalate: still unconfirmed ESCALATE_AFTER_MIN after the slot -> tell caregivers (not the patient). */
export async function escalateJob(d: Deps, data: unknown) {
  const j = DoseJob.parse(data);
  const p = await d.repo.patient(j.patientId);
  if (!p) return;
  const group = (await d.repo.doseGroupAt(p.id, new Date(j.scheduledFor))).filter(isOpen);
  if (!group.length) return;
  const alertId = await d.repo.createAlert({ householdId: p.household_id, type: "unconfirmed_dose", dedupeKey: `unconfirmed:${p.id}:${j.scheduledFor}`, doseEventId: group[0]!.dose_event_id });
  if (!alertId) return;
  for (const cg of await d.repo.caregivers(p.household_id)) {
    if (cg.phone === p.phone) continue;
    const slot = slotLabel(cg.language, group[0]!.slot);
    const list = group.map((g) => lineFor(cg.language, g)).join("\n");
    await notify(d, {
      to: cg.phone,
      householdId: p.household_id,
      language: cg.language,
      template: "dose_unconfirmed",
      params: { patient: p.name, slot, list },
      session: { kind: "text", body: t(cg.language, "escalate_caregiver", { patient: p.name, slot, list }) },
    });
  }
  await d.repo.markAlertSent(alertId, d.clock.now());
}

/** alerts.expiry_scan (daily 09:00 IST): expiry_30 / expiry_7 / expired and refill (≤5 days of stock). Deduped per strip. */
export async function expiryScanJob(d: Deps) {
  const now = d.clock.now();
  const today = localDate(now, "Asia/Kolkata");
  let sent = 0;
  for (const s of await d.repo.stripsForScan()) {
    const alerts: { type: "expiry_30" | "expiry_7" | "expired" | "refill"; days?: number }[] = [];
    if (s.expiry_month) {
      const type = expiryAlertFor(s.expiry_month, today);
      if (type) alerts.push({ type });
    }
    if (s.pieces_count != null) {
      const sched = await d.repo.activeSchedule(s.household_id, s.medicine_id);
      if (sched) {
        const rate = dosesPerDay(sched.slots as ScheduleSlot[], { kind: "daily" } as Frequency);
        const left = s.pieces_count - (await d.repo.takenSince(s.medicine_id, new Date(s.strip_created_at)));
        if (needsRefill(left, rate)) alerts.push({ type: "refill", days: daysOfStock(left, rate) ?? 0 });
      }
    }
    for (const a of alerts) {
      const id = await d.repo.createAlert({ householdId: s.household_id, type: a.type, dedupeKey: `${a.type}:${s.strip_id}`, medicineId: s.medicine_id, stripId: s.strip_id });
      if (!id) continue;
      for (const cg of await d.repo.caregivers(s.household_id)) {
        const ym = s.expiry_month?.slice(0, 7) ?? null;
        const params = { name: s.display_name, batch: s.batch ?? "?", expiry: formatExpiry(cg.language, ym), days: a.days ?? 0 };
        const key = a.type === "refill" ? "refill_low" : a.type;
        await notify(d, {
          to: cg.phone,
          householdId: s.household_id,
          language: cg.language,
          template: a.type === "refill" ? "refill_alert" : a.type === "expired" ? "expired_strip" : "expiry_soon",
          params,
          session: { kind: "text", body: t(cg.language, key, params) },
        });
      }
      await d.repo.markAlertSent(id, now);
      sent++;
    }
  }
  return sent;
}

/** digest.weekly (Sunday 19:00 IST): last 7 days of dose confirmations per patient, to every caregiver. */
export async function digestJob(d: Deps) {
  const now = d.clock.now();
  const from = new Date(now.getTime() - 7 * 86400000);
  for (const p of await d.repo.patientsForDigest()) {
    const s = await d.repo.weeklyStats(p.id, from, now);
    if (!s.total) continue;
    for (const cg of await d.repo.caregivers(p.household_id)) {
      const params = { patient: p.name, taken: s.taken, total: s.total, missed: s.missed, extra: "" };
      await notify(d, {
        to: cg.phone,
        householdId: p.household_id,
        language: cg.language,
        template: "weekly_digest",
        params,
        session: { kind: "text", body: t(cg.language, "digest_weekly", params).trim() },
      });
    }
  }
}

