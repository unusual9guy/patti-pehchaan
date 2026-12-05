import { buildLabelModel, localDate, t, type Frequency, type Language, type ScheduleSlot } from "@pp/shared";

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const CSS = "body{font-family:sans-serif;max-width:32rem;margin:1rem auto;padding:0 1rem;color:#000}h1{font-size:1.6rem}.band{background:#c00;color:#fff;font-weight:700;padding:.4rem}.exp{font-weight:700}";

const page = (lang: Language, title: string, body: string): string =>
  `<!doctype html>\n<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>\n`;

export interface QrPageRow {
  display_name: string;
  strength: string | null;
  purpose_label: Partial<Record<Language, string>> | null;
  expiry_month: string | null;
  slots: ScheduleSlot[] | null;
  frequency: Frequency | null;
  language: Language | null;
  timezone: string | null;
}

/** Public medicine page. Schedule lines come from the caregiver-entered schedules row via buildLabelModel; nothing identifies the patient or household. */
export function qrPageHtml(r: QrPageRow, now: Date): string {
  const lang = r.language ?? "en";
  const m = buildLabelModel({
    medicine: { displayName: r.display_name, strength: r.strength, purposeLabel: r.purpose_label },
    strip: { expiryMonth: r.expiry_month },
    schedule: r.slots ? { slots: r.slots, frequency: r.frequency ?? { kind: "daily" } } : null,
    language: lang,
    today: localDate(now, r.timezone ?? "Asia/Kolkata"),
  });
  const rows = m.slots.map((s) => `<li>${esc(s.slotText)}, ${esc(s.foodText)}, ${esc(s.quantityText)}</li>`).join("");
  const body = [
    m.expiredText ? `<div class="band">${esc(m.expiredText)}</div>` : "",
    `<h1>${esc(m.title)}</h1>`,
    m.purpose ? `<p>${esc(m.purpose)}</p>` : "",
    rows ? `<ul>${rows}</ul>` : "",
    m.noScheduleText ? `<p>${esc(m.noScheduleText)}</p>` : "",
    m.frequencyText ? `<p>${esc(m.frequencyText)}</p>` : "",
    m.expiry ? `<p class="exp">${esc(m.expiry)}</p>` : "",
    `<p>${esc(t(lang, "qr_ask_chemist"))}</p>`,
  ].join("");
  return page(lang, m.title, body);
}

/** One fixed body for unknown, revoked and stopped alike, so a token's state is not revealed. */
export const qrNotFoundHtml = (): string => page("en", "Not available", `<p>${esc(t("en", "qr_not_found"))}</p>`);

/** Shown when the database is down; the language is unknown without the lookup, so English. */
export const qrUnavailableHtml = (): string => page("en", "Unavailable", `<p>${esc(t("en", "qr_unavailable"))}</p>`);
