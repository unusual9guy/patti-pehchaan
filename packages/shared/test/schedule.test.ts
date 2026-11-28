import { describe, expect, it } from "vitest";
import { DEFAULT_SLOT_TIMES, dosesPerDay, expandForDate, inQuietHours, localTime, zonedToUtc } from "../src/index.js";

const base = {
  id: "s1",
  medicineId: "m1",
  slots: [
    { slot: "morning" as const, food: "after" as const, quantity: 1 },
    { slot: "night" as const, food: "after" as const, quantity: 1 },
  ],
  frequency: { kind: "daily" as const },
  startDate: "2026-12-01",
  endDate: null,
};

describe("schedule expansion", () => {
  it("converts IST slot times to UTC", () => {
    expect(zonedToUtc("2026-12-01", "08:00", "Asia/Kolkata").toISOString()).toBe("2026-12-01T02:30:00.000Z");
    expect(localTime(new Date("2026-12-01T15:30:00Z"), "Asia/Kolkata")).toBe("21:00");
  });

  it("expands a daily schedule into one dose per slot", () => {
    const doses = expandForDate(base, "2026-12-03", DEFAULT_SLOT_TIMES, "Asia/Kolkata");
    expect(doses.map((d) => [d.slot, d.scheduledFor.toISOString()])).toEqual([
      ["morning", "2026-12-03T02:30:00.000Z"],
      ["night", "2026-12-03T15:30:00.000Z"],
    ]);
  });

  it("returns nothing before start or after end", () => {
    expect(expandForDate(base, "2026-11-30", DEFAULT_SLOT_TIMES, "Asia/Kolkata")).toEqual([]);
    expect(expandForDate({ ...base, endDate: "2026-12-05" }, "2026-12-06", DEFAULT_SLOT_TIMES, "Asia/Kolkata")).toEqual([]);
    expect(expandForDate({ ...base, endDate: "2026-12-05" }, "2026-12-05", DEFAULT_SLOT_TIMES, "Asia/Kolkata")).toHaveLength(2);
  });

  it("handles weekly and alternate-day rules", () => {
    const weekly = { ...base, frequency: { kind: "weekly" as const, weekdays: [0] } }; // Sundays
    expect(expandForDate(weekly, "2026-12-06", DEFAULT_SLOT_TIMES, "Asia/Kolkata")).toHaveLength(2); // Sunday
    expect(expandForDate(weekly, "2026-12-07", DEFAULT_SLOT_TIMES, "Asia/Kolkata")).toHaveLength(0);
    const alt = { ...base, frequency: { kind: "alternate" as const } };
    expect(expandForDate(alt, "2026-12-03", DEFAULT_SLOT_TIMES, "Asia/Kolkata")).toHaveLength(2);
    expect(expandForDate(alt, "2026-12-04", DEFAULT_SLOT_TIMES, "Asia/Kolkata")).toHaveLength(0);
  });

  it("computes doses per day for refill maths", () => {
    expect(dosesPerDay(base.slots, { kind: "daily" })).toBe(2);
    expect(dosesPerDay(base.slots, { kind: "alternate" })).toBe(1);
    expect(dosesPerDay(base.slots, { kind: "weekly", weekdays: [0] })).toBeCloseTo(2 / 7);
  });

  it("detects quiet hours across midnight", () => {
    const q = { start: "22:30", end: "07:00" };
    expect(inQuietHours("23:00", q)).toBe(true);
    expect(inQuietHours("06:59", q)).toBe(true);
    expect(inQuietHours("07:00", q)).toBe(false);
    expect(inQuietHours("21:00", q)).toBe(false);
  });
});
