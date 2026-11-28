import { describe, expect, it } from "vitest";
import { LABELS, LANGUAGES, MESSAGES, WA_LIMITS, formatExpiry, placeholders, pendingReview, t } from "../src/index.js";

describe("i18n", () => {
  it("every message has the same placeholders in en, hi and bn", () => {
    for (const [key, e] of Object.entries(MESSAGES)) {
      const en = placeholders(e.en);
      expect(placeholders(e.hi), `${key}/hi`).toEqual(en);
      expect(placeholders(e.bn), `${key}/bn`).toEqual(en);
    }
  });

  it("no language string is empty", () => {
    for (const [key, e] of Object.entries({ ...MESSAGES, ...LABELS })) {
      for (const l of LANGUAGES) expect(e[l].trim().length, `${key}/${l}`).toBeGreaterThan(0);
    }
  });

  it("button and list labels fit WhatsApp limits in every language", () => {
    for (const [key, e] of Object.entries(LABELS)) {
      const limit = key.startsWith("slot") ? WA_LIMITS.listRowTitle : WA_LIMITS.buttonTitle;
      for (const l of LANGUAGES) expect([...e[l]].length, `${key}/${l}`).toBeLessThanOrEqual(limit);
    }
  });

  it("bodies stay under the WhatsApp body limit", () => {
    for (const [key, e] of Object.entries(MESSAGES)) {
      for (const l of LANGUAGES) expect(e[l].length, `${key}/${l}`).toBeLessThan(WA_LIMITS.body - 200);
    }
  });

  it("interpolates and refuses missing params", () => {
    expect(t("en", "ask_slots", { name: "Telma 40" })).toContain("Telma 40");
    expect(() => t("hi", "ask_slots")).toThrow(/missing param/);
  });

  it("dose and identification wording is flagged for clinical review", () => {
    const pending = pendingReview();
    for (const k of ["reminder", "identify_answer", "identify_ask_chemist", "expired", "schedule_saved", "food_after"]) {
      expect(pending).toContain(k);
    }
  });

  it("formats expiry months per language", () => {
    expect(formatExpiry("en", "2027-08")).toBe("Aug 2027");
    expect(formatExpiry("hi", "2027-08-01")).toBe("अगस्त 2027");
    expect(formatExpiry("bn", "2027-01")).toBe("জানুয়ারি 2027");
    expect(formatExpiry("en", null)).toBe("?");
  });
});
