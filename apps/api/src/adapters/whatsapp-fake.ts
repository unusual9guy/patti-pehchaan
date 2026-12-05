import { createHash } from "node:crypto";
import type { MediaBlob, OutMsg, WhatsAppClient } from "../ports.js";

/** In-memory WhatsApp: records sends, serves media you register. Used by tests and `pnpm simulate`. */
export class FakeWhatsApp implements WhatsAppClient {
  readonly sent: { to: string; msg: OutMsg; waMessageId: string }[] = [];
  private media = new Map<string, { bytes: Uint8Array; mimeType: string }>();
  private n = 0;

  addMedia(mediaId: string, bytes: Uint8Array, mimeType = "image/jpeg"): void {
    this.media.set(mediaId, { bytes, mimeType });
  }

  async send(to: string, msg: OutMsg) {
    const waMessageId = `wamid.fake.${++this.n}`;
    this.sent.push({ to, msg, waMessageId });
    return { waMessageId };
  }

  async fetchMedia(mediaId: string): Promise<MediaBlob> {
    const m = this.media.get(mediaId);
    if (!m) throw new Error(`fake media ${mediaId} not registered`);
    return { ...m, sha256: createHash("sha256").update(m.bytes).digest("hex") };
  }

  /** Text of every message sent to `to` (template messages render as name + params). */
  textsTo(to: string): string[] {
    return this.sent.filter((s) => s.to === to).map((s) => renderText(s.msg));
  }

  last(to: string): OutMsg | undefined {
    return this.sent.filter((s) => s.to === to).at(-1)?.msg;
  }
}

export function renderText(m: OutMsg): string {
  switch (m.kind) {
    case "text":
      return m.body;
    case "buttons":
      return `${m.body}\n[${m.buttons.map((b) => b.title).join("] [")}]`;
    case "list":
      return `${m.body}\n(${m.button}: ${m.rows.map((r) => r.title).join(" | ")})`;
    case "document":
      return `document:${m.filename}`;
    case "template":
      return `template:${m.name}/${m.language}(${m.bodyParams.join(" | ")})`;
  }
}
