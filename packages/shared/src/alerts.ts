import { daysBetween } from "./time.js";
import type { AlertType } from "./types.js";

/**
 * Expiry rule: strips print MM/YYYY; a medicine is usable through the LAST day of that month.
 * expiryMonth = "YYYY-MM-01" (first of month, as stored).
 */
export function lastDayOfMonth(expiryMonth: string): string {
  const [y, m] = expiryMonth.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

export function expiryAlertFor(expiryMonth: string, today: string): Extract<AlertType, "expiry_30" | "expiry_7" | "expired"> | null {
  const left = daysBetween(today, lastDayOfMonth(expiryMonth));
  if (left < 0) return "expired";
  if (left <= 7) return "expiry_7";
  if (left <= 30) return "expiry_30";
  return null;
}

export const REFILL_THRESHOLD_DAYS = 5;

/** Days of stock left; null when pieces or dose rate unknown. */
export function daysOfStock(piecesLeft: number | null, dosesPerDay: number): number | null {
  if (piecesLeft == null || dosesPerDay <= 0) return null;
  return Math.floor(piecesLeft / dosesPerDay);
}

export function needsRefill(piecesLeft: number | null, dosesPerDay: number): boolean {
  const d = daysOfStock(piecesLeft, dosesPerDay);
  return d != null && d <= REFILL_THRESHOLD_DAYS;
}

/** Duplicate-salt warning: returns salts present in more than one active medicine. */
export function duplicateSalts(medicines: { id: string; salts: string[] }[]): Map<string, string[]> {
  const bySalt = new Map<string, string[]>();
  for (const m of medicines) {
    for (const s of new Set(m.salts.map((x) => x.trim().toLowerCase()).filter(Boolean))) {
      bySalt.set(s, [...(bySalt.get(s) ?? []), m.id]);
    }
  }
  return new Map([...bySalt].filter(([, ids]) => ids.length > 1));
}
