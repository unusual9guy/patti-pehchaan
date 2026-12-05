/** WhatsApp Cloud API interactive limits (Meta docs). Enforced in tests and in the sender. */
export const WA_LIMITS = {
  buttonTitle: 20,
  maxButtons: 3,
  listRowTitle: 24,
  listButtonText: 20,
  maxListRows: 10,
  body: 1024,
  sessionWindowHours: 24,
} as const;

/** Button / list-row ids are language-independent and parsed by the conversation engine. */
export const ACTION = {
  lang: (l: string) => `lang:${l}`,
  confirm: (medicineId: string) => `confirm:${medicineId}`,
  fix: (medicineId: string) => `fix:${medicineId}`,
  consent: (answer: "yes" | "no") => `consent:${answer}`,
  /** slots = comma list (morning,night) or "none" */
  slots: (medicineId: string, slots: string) => `slots:${medicineId}:${slots}`,
  food: (medicineId: string, slots: string, food: string) => `food:${medicineId}:${slots}:${food}`,
  /** queue a label sheet for this patient's active medicines */
  labels: (patientId: string) => `labels:${patientId}`,
  /** one dose event id stands for its whole group (same patient + scheduled_for) */
  dose: (action: "taken" | "later" | "skip", doseEventId: string) => `dose:${action}:${doseEventId}`,
} as const;

export function parseAction(id: string): { kind: string; args: string[] } {
  const [kind = "", ...args] = id.split(":");
  return { kind, args };
}

/**
 * Business-initiated message templates (needed outside the 24 h window). Body text comes from MESSAGES
 * with {placeholders} replaced by {{1}}, {{2}}... in `params` order. Generated into
 * infra/whatsapp/templates.json by scripts/gen-templates.mjs; submit those to Meta for approval.
 * Template params cannot contain newlines: the sender joins list lines with "; ".
 */
export const TEMPLATES = {
  dose_reminder: { message: "reminder", params: ["slot", "patient", "list"], quickReplies: ["btn_taken", "btn_later", "btn_skip"] },
  dose_unconfirmed: { message: "escalate_caregiver", params: ["patient", "slot", "list"], quickReplies: [] },
  expiry_soon: { message: "expiry_30", params: ["name", "batch", "expiry"], quickReplies: [] },
  expired_strip: { message: "expired", params: ["name", "batch", "expiry"], quickReplies: [] },
  refill_alert: { message: "refill_low", params: ["name", "days"], quickReplies: [] },
  weekly_digest: { message: "digest_weekly", params: ["patient", "taken", "total", "missed"], quickReplies: [] },
} as const;
export type TemplateName = keyof typeof TEMPLATES;
