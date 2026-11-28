/** Timezone helpers without a date library. IST has no DST, but this works for any IANA zone. */

function offsetMinutes(utc: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(utc);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - utc.getTime()) / 60000);
}

/** Local wall time (YYYY-MM-DD + HH:MM) in timeZone -> UTC instant. */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const [hh, mm] = time.split(":").map(Number) as [number, number];
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const off = offsetMinutes(guess, timeZone);
  return new Date(guess.getTime() - off * 60000);
}

/** UTC instant -> local calendar date YYYY-MM-DD in timeZone. */
export function localDate(utc: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(utc);
}

/** UTC instant -> local HH:MM in timeZone. */
export function localTime(utc: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(utc);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
}

export function weekday(date: string): number {
  return new Date(date + "T00:00:00Z").getUTCDay();
}

/** "08:00" style check; minutes since midnight. */
export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number) as [number, number];
  return h * 60 + m;
}

export function inQuietHours(time: string, quiet: { start: string; end: string }): boolean {
  const t = toMinutes(time);
  const s = toMinutes(quiet.start);
  const e = toMinutes(quiet.end);
  return s <= e ? t >= s && t < e : t >= s || t < e;
}
