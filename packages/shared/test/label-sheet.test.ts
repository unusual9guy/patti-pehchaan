import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LANGUAGES, buildLabelModel, renderLabelSheetHtml, type LabelInput, type LabelModel, type Language } from "../src/index.js";

const input = (language: Language): LabelInput => ({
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
    frequency: { kind: "alternate" },
  },
  language,
  today: "2026-12-05",
});

const models = (language: Language): LabelModel[] => [
  { ...buildLabelModel(input(language)), qrPayload: "https://pehchaan.example/m/1" },
  buildLabelModel({ ...input(language), strip: { expiryMonth: "2026-01-01" } }),
  buildLabelModel({ ...input(language), schedule: null }),
];

const golden = (lang: string) => new URL(`./golden/label-sheet.${lang}.html`, import.meta.url);

describe("renderLabelSheetHtml", () => {
  it.each(LANGUAGES)("matches golden %s", (lang) => {
    const html = renderLabelSheetHtml(models(lang), [2, 1, 1], lang);
    if (process.env.UPDATE_GOLDEN === "1") {
      mkdirSync(new URL("./golden/", import.meta.url), { recursive: true });
      writeFileSync(golden(lang), html);
    }
    expect(existsSync(golden(lang))).toBe(true);
    expect(html).toBe(readFileSync(golden(lang), "utf8"));
  });

  it("3 medicines x [10,4,1] = 15 labels over pages, none split", () => {
    const html = renderLabelSheetHtml(models("en"), [10, 4, 1]);
    const pages = html.split('<section class="page">').slice(1);
    expect(pages.length).toBe(2);
    expect(html.match(/<article class="label/g)!.length).toBe(15);
    for (const p of pages) {
      const body = p.split("</section>")[0]!;
      expect(body.match(/<article/g)!.length).toBe(body.match(/<\/article>/g)!.length);
    }
    expect(html).toContain("break-inside:avoid");
  });

  it("QR svg only with qrPayload; expired gets red band; name >= 14pt", () => {
    const [withQr, expired, plain] = models("en") as [LabelModel, LabelModel, LabelModel];
    const one = (m: LabelModel) => renderLabelSheetHtml([m], [1]);
    expect(one(withQr)).toContain('class="qr"');
    expect(one(expired)).not.toContain('class="qr"');
    expect(one(plain)).not.toContain('class="qr"');
    expect(one(expired)).toContain("label expired");
    expect(one(plain)).not.toContain("label expired");
    const pt = Number(/\.name\{[^}]*font-size:(\d+(?:\.\d+)?)pt/.exec(one(plain))![1]);
    expect(pt).toBeGreaterThanOrEqual(14);
  });

  it("escapes html in text", () => {
    const m = { ...models("en")[2]!, title: "<b>x</b>" };
    expect(renderLabelSheetHtml([m], [1])).not.toContain("<b>x</b>");
  });
});
