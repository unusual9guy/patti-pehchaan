/** Parses a caregiver's correction text ("expiry 08/2027", "batch AB12", "name Telma 40", "pieces 10"). Pure. */
export type Fix =
  | { field: "expiry"; value: string } // YYYY-MM
  | { field: "batch"; value: string }
  | { field: "name"; value: string }
  | { field: "pieces"; value: number };

const KEYS: Record<Fix["field"], string[]> = {
  expiry: ["expiry", "exp", "expires", "एक्सपायरी", "समाप्ति", "মেয়াদ", "এক্সপায়ারি"],
  batch: ["batch", "b.no", "lot", "बैच", "ব্যাচ"],
  name: ["name", "नाम", "নাম"],
  pieces: ["pieces", "tablets", "left", "गोलियाँ", "टुकड़े", "পিস", "ট্যাবলেট"],
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "08/2027", "8-27", "08.2027", "Aug 2027", "aug-27" -> "2027-08". A full date (dd/mm/yyyy) is rejected. */
export function parseExpiry(s: string): string | null {
  const v = s.trim().toLowerCase();
  let m = /^(\d{1,2})\s*[/\-.\s]\s*(\d{2}|\d{4})$/.exec(v);
  if (m) return ym(Number(m[2]), Number(m[1]));
  m = /^([a-z]{3})[a-z]*\.?\s*[/\-.\s]?\s*(\d{2}|\d{4})$/.exec(v);
  if (m) {
    const i = MONTHS.indexOf(m[1]!);
    return i < 0 ? null : ym(Number(m[2]), i + 1);
  }
  return null;
}

function ym(year: number, month: number): string | null {
  const y = year < 100 ? 2000 + year : year;
  if (month < 1 || month > 12 || y < 2000 || y > 2099) return null;
  return `${y}-${String(month).padStart(2, "0")}`;
}

export function parseFix(text: string): Fix | null {
  const t = text.trim();
  for (const [field, keys] of Object.entries(KEYS) as [Fix["field"], string[]][]) {
    for (const k of [...keys].sort((a, b) => b.length - a.length)) {
      if (!t.toLowerCase().startsWith(k)) continue;
      const rest = t.slice(k.length).replace(/^\s*[:=\-]?\s*/, "").trim();
      if (!rest) return null;
      if (field === "expiry") {
        const v = parseExpiry(rest);
        return v ? { field, value: v } : null;
      }
      if (field === "pieces") {
        const n = Number.parseInt(rest, 10);
        return Number.isFinite(n) && n >= 0 && n < 10000 ? { field, value: n } : null;
      }
      return { field, value: rest.slice(0, 80) };
    }
  }
  return null;
}
