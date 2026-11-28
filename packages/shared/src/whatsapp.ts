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
  slots: (medicineId: string, slots: string) => `slots:${medicineId}:${slots}`,
  food: (medicineId: string, food: string) => `food:${medicineId}:${food}`,
  dose: (action: "taken" | "later" | "skip", doseEventIds: string) => `dose:${action}:${doseEventIds}`,
} as const;

export function parseAction(id: string): { kind: string; args: string[] } {
  const [kind = "", ...args] = id.split(":");
  return { kind, args };
}
