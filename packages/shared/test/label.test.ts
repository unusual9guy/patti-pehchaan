import { describe, expect, it } from "vitest";
import { LANGUAGES, buildLabelModel, foodLabel, pendingReview, slotLabel, t, type LabelInput } from "../src/index.js";

const base: LabelInput = {
  medicine: {
    displayName: "Telma",
    strength: "40 mg",
    purposeLabel: { en: "For blood pressure", hi: "ब्लड प्रेशर के लिए", bn: "রক্তচাপের জন্য" },
  },
  strip: { expiryMonth: "2027-08-01" },
  schedule: {
    slots: [
      { slot: "morning", food: "after", quantity: 1 },
      { slot: "afternoon", food: "any", quantity: 2 },
      { slot: "night", food: "before", quantity: 1 },
    ],
    frequency: { kind: "daily" },
  },
  language: "en",
  today: "2026-12-05",
};

describe("buildLabelModel", () => {
  it.each(LANGUAGES)("builds in %s", (language) => {
    const m = buildLabelModel({ ...base, language });
    expect(m.title).toBe("Telma 40 mg");
    expect(m.purpose).toBe(base.medicine.purposeLabel![language]);
    expect(m.slots.map((s) => s.icon)).toEqual(["sun", "half-sun", "moon"]);
    expect(m.slots.map((s) => s.foodIcon)).toEqual(["after-food", "any-time", "before-food"]);
    expect(m.slots[0]!.slotText).toBe(slotLabel(language, "morning"));
    expect(m.slots[0]!.foodText).toBe(foodLabel(language, "after"));
    expect(m.slots[1]!.quantity).toBe(2);
    expect(m.slots[1]!.quantityText).toBe(t(language, "label_qty", { n: 2 }));
    expect(m.expiry).toBe("08/2027");
    expect(m.expired).toBe(false);
    expect(m.noScheduleText).toBeNull();
    expect(m.qrPayload).toBeNull();
  });

  it("no schedule: no slots, fixed notice, no invented dosing", () => {
    for (const language of LANGUAGES) {
      const m = buildLabelModel({ ...base, schedule: null, language });
      expect(m.slots).toEqual([]);
      expect(m.noScheduleText).toBe(t(language, "label_no_schedule"));
    }
  });

  it("expired strip is flagged through the last day of the month", () => {
    const m = buildLabelModel({ ...base, strip: { expiryMonth: "2026-11-01" } });
    expect(m.expired).toBe(true);
    expect(m.expiry).toBe("11/2026");
    expect(m.expiredText).toBe(t("en", "label_expired"));
    expect(buildLabelModel({ ...base, strip: { expiryMonth: "2026-12-01" } }).expired).toBe(false);
  });

  it("missing expiry is null and not expired", () => {
    const m = buildLabelModel({ ...base, strip: { expiryMonth: null } });
    expect(m.expiry).toBeNull();
    expect(m.expired).toBe(false);
    expect(m.expiredText).toBeNull();
  });

  it("missing purpose in patient language is null; frequency uses fixed templates", () => {
    const m = buildLabelModel({
      ...base,
      language: "hi",
      medicine: { ...base.medicine, strength: null, purposeLabel: { en: "x" } },
      schedule: { slots: base.schedule!.slots, frequency: { kind: "alternate" } },
    });
    expect(m.title).toBe("Telma");
    expect(m.purpose).toBeNull();
    expect(m.frequencyText).toBe(t("hi", "label_freq_alternate"));
  });

  it("label strings are pending review", () => {
    const p = pendingReview();
    for (const k of ["label_expired", "label_no_schedule", "label_qty", "label_freq_alternate", "label_freq_weekly"]) {
      expect(p).toContain(k);
    }
  });
});
