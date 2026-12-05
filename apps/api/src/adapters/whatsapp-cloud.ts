import { createHash } from "node:crypto";
import type { MediaBlob, OutMsg, WhatsAppClient } from "../ports.js";

/** WhatsApp Cloud API (graph.facebook.com). Auth: Bearer WA_ACCESS_TOKEN. Timeout 15 s per call. */
export class CloudWhatsApp implements WhatsAppClient {
  constructor(
    private readonly o: { phoneNumberId: string; token: string; version: string; fetch?: typeof fetch; timeoutMs?: number },
  ) {}

  private get f() {
    return this.o.fetch ?? fetch;
  }

  private async call(url: string, init: RequestInit = {}): Promise<Response> {
    const res = await this.f(url, {
      ...init,
      headers: { authorization: `Bearer ${this.o.token}`, ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(this.o.timeoutMs ?? 15000),
    });
    if (!res.ok) throw new Error(`whatsapp ${init.method ?? "GET"} ${new URL(url).pathname} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res;
  }

  async send(to: string, msg: OutMsg): Promise<{ waMessageId: string }> {
    const url = `https://graph.facebook.com/${this.o.version}/${this.o.phoneNumberId}/messages`;
    const res = await this.call(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toGraphPayload(to, msg)),
    });
    const json = (await res.json()) as { messages?: { id: string }[] };
    return { waMessageId: json.messages?.[0]?.id ?? "" };
  }

  /** Two hops: GET /{media-id} -> { url, mime_type }, then GET url (also Bearer). Media URLs expire in ~5 min. */
  async fetchMedia(mediaId: string): Promise<MediaBlob> {
    const meta = (await (await this.call(`https://graph.facebook.com/${this.o.version}/${mediaId}`)).json()) as { url: string; mime_type: string };
    const bytes = new Uint8Array(await (await this.call(meta.url)).arrayBuffer());
    return { bytes, mimeType: meta.mime_type, sha256: createHash("sha256").update(bytes).digest("hex") };
  }
}

/** Maps OutMsg to the Graph API /messages body. Exported for tests. */
export function toGraphPayload(to: string, msg: OutMsg): Record<string, unknown> {
  const base = { messaging_product: "whatsapp", recipient_type: "individual", to };
  switch (msg.kind) {
    case "text":
      return { ...base, type: "text", text: { body: msg.body, preview_url: false } };
    case "buttons":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "button",
          body: { text: msg.body },
          action: { buttons: msg.buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })) },
        },
      };
    case "list":
      return {
        ...base,
        type: "interactive",
        interactive: {
          type: "list",
          body: { text: msg.body },
          action: { button: msg.button, sections: [{ title: "Options", rows: msg.rows }] },
        },
      };
    case "document":
      return {
        ...base,
        type: "document",
        document: { link: msg.url, filename: msg.filename, ...(msg.caption ? { caption: msg.caption } : {}) },
      };
    case "template":
      return {
        ...base,
        type: "template",
        template: {
          name: msg.name,
          language: { code: msg.language },
          components: [
            { type: "body", parameters: msg.bodyParams.map((text) => ({ type: "text", text })) },
            ...(msg.quickReplyPayloads ?? []).map((payload, index) => ({
              type: "button",
              sub_type: "quick_reply",
              index: String(index),
              parameters: [{ type: "payload", payload }],
            })),
          ],
        },
      };
  }
}
