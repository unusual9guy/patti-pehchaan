import { addDays, DEFAULT_SLOT_TIMES, expandForDate, localDate, zonedToUtc, type Frequency, type ScheduleSlot } from "@pp/shared";
import { JOBS } from "../ports.js";
import type { Deps } from "../context.js";

/**
 * dose.expand_day for one patient: close yesterday (pending -> missed), insert today's dose_events
 * that are still in the future, and enqueue reminder.send at scheduled_for and dose.escalate at
 * scheduled_for + ESCALATE_AFTER_MIN. singletonKey makes re-runs idempotent.
 */
export async function expandPatientDay(d: Deps, patientId: string, date?: string): Promise<{ created: number; reminders: number }> {
  const p = await d.repo.patient(patientId);
  if (!p) return { created: 0, reminders: 0 };
  const now = d.clock.now();
  const day = date ?? localDate(now, p.timezone);
  await d.repo.markMissedBefore(p.id, zonedToUtc(day, "00:00", p.timezone));

  const slotTimes = { ...DEFAULT_SLOT_TIMES, ...p.slot_times };
  const rows = [];
  for (const s of await d.repo.schedulesForPatient(p.id)) {
    const doses = expandForDate(
      { id: s.id, medicineId: s.medicine_id, slots: s.slots as ScheduleSlot[], frequency: s.frequency as Frequency, startDate: s.start_date, endDate: s.end_date },
      day,
      slotTimes,
      p.timezone,
    );
    for (const x of doses)
      if (x.scheduledFor > now)
        rows.push({ householdId: s.household_id, patientId: p.id, scheduleId: s.id, medicineId: s.medicine_id, slot: x.slot, scheduledFor: x.scheduledFor });
  }
  const created = await d.repo.upsertDoseEvents(rows);

  const times = [...new Set(rows.map((r) => r.scheduledFor.toISOString()))];
  for (const iso of times) {
    const at = new Date(iso);
    await d.queue.send(JOBS.reminder, { patientId: p.id, scheduledFor: iso }, { startAfter: at, singletonKey: `rem:${p.id}:${iso}` });
    await d.queue.send(
      JOBS.escalate,
      { patientId: p.id, scheduledFor: iso },
      { startAfter: new Date(at.getTime() + d.config.ESCALATE_AFTER_MIN * 60000), singletonKey: `esc:${p.id}:${iso}` },
    );
  }
  return { created, reminders: times.length };
}

export async function expandAll(d: Deps): Promise<number> {
  let n = 0;
  for (const id of await d.repo.patientsWithActiveSchedules()) n += (await expandPatientDay(d, id)).created;
  return n;
}

export const tomorrow = (date: string) => addDays(date, 1);
