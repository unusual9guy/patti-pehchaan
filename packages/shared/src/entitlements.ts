import type { Plan } from "./types.js";

/** Locked 28 Nov 2026 (to confirm later): free = 1 patient + 3 medicines; Family ₹149/mo or ₹1,199/yr. */
export const PLAN_LIMITS: Record<Plan, { patients: number; activeMedicines: number; voiceNotes: boolean; identification: boolean }> = {
  free: { patients: 1, activeMedicines: 3, voiceNotes: false, identification: true },
  family: { patients: 2, activeMedicines: Number.POSITIVE_INFINITY, voiceNotes: true, identification: true },
};

export const PRICES_INR = { family_monthly: 149, family_yearly: 1199 } as const;

export function canAddMedicine(plan: Plan, currentNonStopped: number): boolean {
  return currentNonStopped < PLAN_LIMITS[plan].activeMedicines;
}

export function canAddPatient(plan: Plan, currentPatients: number): boolean {
  return currentPatients < PLAN_LIMITS[plan].patients;
}
