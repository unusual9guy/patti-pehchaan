import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { LANGUAGES, buildLabelModel, renderLabelSheetHtml, type LabelInput, type Language } from "@pp/shared";
import { chromium } from "playwright-core";
import { describe, expect, it } from "vitest";
import { ChromiumPdf } from "../src/adapters/pdf-chromium.js";
import { FakePdf } from "../src/adapters/pdf-fake.js";
import { loadConfig } from "../src/config.js";
import { buildDeps } from "../src/deps.js";

const quiet = { info() {}, warn() {}, error() {} } as never;
const goldenUrl = new URL("./golden/labels.pdf.json", import.meta.url);
type Golden = Record<string, { pages: number; fonts: string[] }> & { maxBytes?: never };

/** Locally installed Chromium only; never downloads. */
function findChromium(): string | undefined {
  const cands = [process.env.PDF_CHROMIUM_PATH, chromium.executablePath()];
  const pw = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(process.env.LOCALAPPDATA ?? join(homedir(), ".cache"), "ms-playwright");
  if (existsSync(pw)) {
    for (const d of readdirSync(pw).filter((n) => /^chromium-\d+$/.test(n)).sort().reverse()) {
      cands.push(join(pw, d, "chrome-win64", "chrome.exe"), join(pw, d, "chrome-linux", "chrome"), join(pw, d, "chrome-linux64", "chrome"));
    }
  }
  cands.push("/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome");
  return cands.find((p): p is string => !!p && existsSync(p));
}

const input = (language: Language, name: string): LabelInput => ({
  medicine: {
    displayName: name,
    strength: "40 mg",
    purposeLabel: { en: "For blood pressure", hi: "ब्लड प्रेशर के लिए", bn: "রক্তচাপের জন্য" },
  },
  strip: { expiryMonth: "2027-08-01" },
  schedule: { slots: [{ slot: "morning", food: "after", quantity: 1 }, { slot: "night", food: "before", quantity: 1 }], frequency: { kind: "daily" } },
  language,
  today: "2026-12-05",
});

const sheet = (lang: Language) =>
  renderLabelSheetHtml(["Telma", "Glycomet", "Ecosprin"].map((n) => buildLabelModel(input(lang, n))), [10, 10, 10], lang);

/** Page count and font names read straight from the PDF object dictionaries. */
function inspect(pdf: Uint8Array): { pages: number; fonts: string[] } {
  const s = Buffer.from(pdf).toString("latin1");
  const pages = (s.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  const fonts = [...new Set([...s.matchAll(/\/BaseFont\s*\/([^\s/\]>]+)/g)].map((m) => m[1]!.replace(/^[A-Z]{6}\+/, "")))].sort();
  return { pages, fonts };
}

const exe = findChromium();

describe("PdfRenderer", () => {
  it("fake returns a PDF and records the html", async () => {
    const f = new FakePdf();
    const out = await f.render("<p>x</p>");
    expect(Buffer.from(out).subarray(0, 5).toString()).toBe("%PDF-");
    expect(f.rendered).toEqual(["<p>x</p>"]);
  });

  it("deps use the fake unless PDF_RENDERER=chromium", async () => {
    expect((await buildDeps(loadConfig({}), quiet)).pdf).toBeInstanceOf(FakePdf);
    expect((await buildDeps(loadConfig({ PDF_RENDERER: "chromium" }), quiet)).pdf).toBeInstanceOf(ChromiumPdf);
  });

  describe.skipIf(!exe)("chromium adapter (golden)", () => {
    it.each(LANGUAGES.filter((l) => l !== "en"))("renders %s sheet as A4 PDF < 1 MB with Noto fonts", async (lang) => {
      const r = new ChromiumPdf({ executablePath: exe });
      let pdf: Uint8Array;
      try {
        pdf = await r.render(sheet(lang));
      } finally {
        await r.close();
      }
      expect(pdf.byteLength).toBeLessThan(1_000_000);
      const got = inspect(pdf);
      if (process.env.UPDATE_GOLDEN === "1") {
        const cur = existsSync(goldenUrl) ? (JSON.parse(readFileSync(goldenUrl, "utf8")) as Golden) : {};
        writeFileSync(goldenUrl, JSON.stringify({ ...cur, [lang]: got }, null, 2) + "\n");
      }
      const golden = JSON.parse(readFileSync(goldenUrl, "utf8")) as Golden;
      expect(got).toEqual(golden[lang]);
      expect(got.pages).toBe(3);
      expect(got.fonts.every((f) => f.startsWith("NotoSans"))).toBe(true);
    }, 60_000);
  });
});
