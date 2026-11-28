import type { Language } from "../types.js";

const MONTHS: Record<Language, string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  hi: ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
  bn: ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"],
};

/** "2027-08" or "2027-08-01" -> "Aug 2027" / "अगस्त 2027" / "আগস্ট 2027". */
export function formatExpiry(lang: Language, yearMonth: string | null): string {
  if (!yearMonth) return "?";
  const [y, m] = yearMonth.split("-");
  const name = MONTHS[lang][Number(m) - 1];
  return name ? `${name} ${y}` : yearMonth;
}

const JOIN: Record<Language, string> = { en: " and ", hi: " और ", bn: " ও " };

export function joinList(lang: Language, items: string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + JOIN[lang] + items[items.length - 1];
}
