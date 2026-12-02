import { describe, expect, it } from "vitest";
import { LABELS, LANGUAGES, MESSAGES, placeholders, TEMPLATES, WA_LIMITS } from "../src/index.js";

describe("WhatsApp templates", () => {
  for (const [name, tpl] of Object.entries(TEMPLATES)) {
    it(`${name}: params cover the message's placeholders`, () => {
      for (const lang of LANGUAGES) {
        const ph = placeholders(MESSAGES[tpl.message][lang]).filter((p) => p !== "extra");
        expect([...tpl.params].sort()).toEqual(ph);
      }
      expect(tpl.quickReplies.length).toBeLessThanOrEqual(WA_LIMITS.maxButtons);
      for (const q of tpl.quickReplies) for (const lang of LANGUAGES) expect(LABELS[q][lang].length).toBeLessThanOrEqual(25);
      expect(name).toMatch(/^[a-z0-9_]+$/);
    });
  }
});
