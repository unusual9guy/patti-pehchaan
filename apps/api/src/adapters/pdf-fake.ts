import type { PdfRenderer } from "../ports.js";

/** No browser: returns a tiny valid-looking PDF and remembers the html it was given. */
export class FakePdf implements PdfRenderer {
  rendered: string[] = [];

  async render(html: string): Promise<Uint8Array> {
    this.rendered.push(html);
    return new TextEncoder().encode("%PDF-1.4\n% fake label sheet\n%%EOF\n");
  }
}
