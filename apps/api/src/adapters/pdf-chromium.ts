import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, type Browser } from "playwright-core";
import type { PdfRenderer } from "../ports.js";

const require = createRequire(import.meta.url);

// Fontsource subsets per script. Chromium falls back per glyph along the font-family list.
const FACES: { family: string; pkg: string; file: string }[] = [
  { family: "Noto Sans", pkg: "noto-sans", file: "noto-sans-latin" },
  { family: "Noto Sans Devanagari", pkg: "noto-sans-devanagari", file: "noto-sans-devanagari-devanagari" },
  { family: "Noto Sans Bengali", pkg: "noto-sans-bengali", file: "noto-sans-bengali-bengali" },
];

let fontCss: string | undefined;
/** Local woff2 files inlined as data URLs, so rendering never touches the network. */
function fonts(): string {
  fontCss ??=
    FACES.flatMap((f) =>
      [400, 700].map((w) => {
        const path = require.resolve(`@fontsource/${f.pkg}/files/${f.file}-${w}-normal.woff2`);
        const b64 = readFileSync(path).toString("base64");
        return `@font-face{font-family:"${f.family}";font-weight:${w};src:url(data:font/woff2;base64,${b64}) format("woff2")}`;
      }),
    ).join("") + `body{font-family:${FACES.map((f) => `"${f.family}"`).join(",")},sans-serif}`;
  return fontCss;
}

export class ChromiumPdf implements PdfRenderer {
  private browser?: Browser;

  constructor(private opts: { executablePath?: string | undefined } = {}) {}

  async render(html: string): Promise<Uint8Array> {
    this.browser ??= await chromium.launch({ ...(this.opts.executablePath ? { executablePath: this.opts.executablePath } : {}), args: ["--no-sandbox"] });
    const page = await this.browser.newPage();
    try {
      await page.setContent(html.replace("</head>", `<style>${fonts()}</style></head>`), { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready);
      return await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    } finally {
      await page.close();
    }
  }

  async close(): Promise<void> {
    await this.browser?.close();
    this.browser = undefined;
  }
}
