import { lastDayOfMonth } from "./alerts.js";
import { foodLabel, slotLabel, t } from "./i18n/index.js";
import { daysBetween } from "./time.js";
import type { Food, Frequency, Language, ScheduleSlot, Slot } from "./types.js";

export type SlotIcon = "sun" | "half-sun" | "moon";
export type FoodIcon = "before-food" | "after-food" | "any-time";

const SLOT_ICON: Record<Slot, SlotIcon> = { morning: "sun", afternoon: "half-sun", night: "moon" };
const FOOD_ICON: Record<Food, FoodIcon> = { before: "before-food", after: "after-food", any: "any-time" };

export interface LabelInput {
  medicine: { displayName: string; strength: string | null; purposeLabel: Partial<Record<Language, string>> | null };
  /** First day of expiry month, "YYYY-MM-DD" (strips.expiry_month). */
  strip: { expiryMonth: string | null };
  /** Caregiver-authored schedule row; null when none exists. */
  schedule: { slots: ScheduleSlot[]; frequency: Frequency } | null;
  language: Language;
  /** "YYYY-MM-DD" local date. */
  today: string;
}

export interface LabelSlotLine {
  slot: Slot;
  icon: SlotIcon;
  slotText: string;
  food: Food;
  foodIcon: FoodIcon;
  foodText: string;
  quantity: number;
  quantityText: string;
}

export interface LabelModel {
  title: string;
  purpose: string | null;
  slots: LabelSlotLine[];
  frequencyText: string | null;
  /** Shown when there is no schedule. */
  noScheduleText: string | null;
  /** "MM/YYYY" or null when unknown. */
  expiry: string | null;
  expired: boolean;
  expiredText: string | null;
  qrPayload: string | null;
}

export function buildLabelModel(input: LabelInput): LabelModel {
  const { medicine, strip, schedule, language: lang, today } = input;
  const title = [medicine.displayName, medicine.strength].filter(Boolean).join(" ");
  const purpose = medicine.purposeLabel?.[lang]?.trim() || null;

  let expiry: string | null = null;
  let expired = false;
  if (strip.expiryMonth) {
    const [y, m] = strip.expiryMonth.split("-");
    expiry = `${m}/${y}`;
    expired = daysBetween(today, lastDayOfMonth(strip.expiryMonth)) < 0;
  }

  const slots = (schedule?.slots ?? []).map((s): LabelSlotLine => ({
    slot: s.slot,
    icon: SLOT_ICON[s.slot],
    slotText: slotLabel(lang, s.slot),
    food: s.food,
    foodIcon: FOOD_ICON[s.food],
    foodText: foodLabel(lang, s.food),
    quantity: s.quantity,
    quantityText: t(lang, "label_qty", { n: s.quantity }),
  }));

  const kind = schedule?.frequency.kind;
  const frequencyText =
    kind === "alternate" ? t(lang, "label_freq_alternate") : kind === "weekly" ? t(lang, "label_freq_weekly") : null;

  return {
    title,
    purpose,
    slots,
    frequencyText,
    noScheduleText: schedule ? null : t(lang, "label_no_schedule"),
    expiry,
    expired,
    expiredText: expired ? t(lang, "label_expired") : null,
    qrPayload: null,
  };
}
