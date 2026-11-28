export const LANGUAGES = ["en", "hi", "bn"] as const;
export type Language = (typeof LANGUAGES)[number];
export const isLanguage = (v: unknown): v is Language => typeof v === "string" && (LANGUAGES as readonly string[]).includes(v);

export const SLOTS = ["morning", "afternoon", "night"] as const;
export type Slot = (typeof SLOTS)[number];

export const FOOD = ["before", "after", "any"] as const;
export type Food = (typeof FOOD)[number];

export type Plan = "free" | "family";
export type MemberRole = "owner" | "co_caregiver" | "viewer";
export type MedicineStatus = "draft" | "active" | "stopped";
export type DoseStatus = "pending" | "taken" | "skipped" | "missed" | "snoozed";
export type IdentifyDecision = "answer" | "ask_chemist" | "not_in_cabinet";
export type AlertType = "expiry_30" | "expiry_7" | "expired" | "refill" | "unconfirmed_dose" | "duplicate_salt";

export interface ScheduleSlot {
  slot: Slot;
  food: Food;
  quantity: number;
}

export type Frequency =
  | { kind: "daily" }
  | { kind: "weekly"; weekdays: number[] } // 0 = Sunday
  | { kind: "alternate" };

/** "HH:MM" 24h local time. */
export type LocalTime = string;
export type SlotTimes = Record<Slot, LocalTime>;
export const DEFAULT_SLOT_TIMES: SlotTimes = { morning: "08:00", afternoon: "13:00", night: "21:00" };
