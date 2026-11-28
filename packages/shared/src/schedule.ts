import { addDays, daysBetween, weekday, zonedToUtc } from "./time.js";
import type { Frequency, ScheduleSlot, Slot, SlotTimes } from "./types.js";

export interface ScheduleInput {
  id: string;
  medicineId: string;
  slots: ScheduleSlot[];
  frequency: Frequency;
  startDate: string; // YYYY-MM-DD (patient-local)
  endDate: string | null;
}

export interface DoseInstance {
  scheduleId: string;
  medicineId: string;
  slot: Slot;
  scheduledFor: Date;
  quantity: number;
}

export function isDueOn(frequency: Frequency, startDate: string, date: string): boolean {
  if (daysBetween(startDate, date) < 0) return false;
  switch (frequency.kind) {
    case "daily":
      return true;
    case "alternate":
      return daysBetween(startDate, date) % 2 === 0;
    case "weekly":
      return frequency.weekdays.includes(weekday(date));
  }
}

/** Expand one schedule into dose instances for the local date. Pure. */
export function expandForDate(
  schedule: ScheduleInput,
  date: string,
  slotTimes: SlotTimes,
  timeZone: string,
): DoseInstance[] {
  if (schedule.endDate && daysBetween(schedule.endDate, date) > 0) return [];
  if (!isDueOn(schedule.frequency, schedule.startDate, date)) return [];
  return schedule.slots.map((s) => ({
    scheduleId: schedule.id,
    medicineId: schedule.medicineId,
    slot: s.slot,
    scheduledFor: zonedToUtc(date, slotTimes[s.slot], timeZone),
    quantity: s.quantity,
  }));
}

/** Course length helper: "for N days" starting today -> inclusive end date. */
export function courseEndDate(startDate: string, days: number): string {
  return addDays(startDate, days - 1);
}

/** Daily dose count for refill maths. Weekly schedules count per-week / 7. */
export function dosesPerDay(slots: ScheduleSlot[], frequency: Frequency): number {
  const perDueDay = slots.reduce((n, s) => n + s.quantity, 0);
  switch (frequency.kind) {
    case "daily":
      return perDueDay;
    case "alternate":
      return perDueDay / 2;
    case "weekly":
      return (perDueDay * frequency.weekdays.length) / 7;
  }
}
