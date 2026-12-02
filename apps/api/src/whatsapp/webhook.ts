import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** X-Hub-Signature-256: "sha256=" + hex HMAC-SHA256(raw body, app secret). Constant-time compare. */
export function verifySignature(rawBody: string, header: string | undefined, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function signBody(rawBody: string, appSecret: string): string {
  return "sha256=" + createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex");
}

/** What the conversation engine consumes. One per WhatsApp message (statuses are dropped). */
export type Inbound =
  | { kind: "text"; id: string; from: string; name: string | null; at: Date; text: string }
  | { kind: "image"; id: string; from: string; name: string | null; at: Date; mediaId: string; mimeType: string; caption: string | null }
  | { kind: "action"; id: string; from: string; name: string | null; at: Date; actionId: string; title: string }
  | { kind: "unsupported"; id: string; from: string; name: string | null; at: Date; type: string };

const Msg = z.object({
  id: z.string(),
  from: z.string(),
  timestamp: z.string(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  image: z.object({ id: z.string(), mime_type: z.string().optional(), caption: z.string().optional() }).optional(),
  interactive: z
    .object({
      type: z.string(),
      button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
      list_reply: z.object({ id: z.string(), title: z.string() }).optional(),
    })
    .optional(),
  button: z.object({ payload: z.string(), text: z.string() }).optional(), // template quick-reply
});

const Payload = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            contacts: z.array(z.object({ wa_id: z.string(), profile: z.object({ name: z.string() }).optional() })).optional(),
            messages: z.array(Msg).optional(),
          }),
        }),
      ),
    }),
  ),
});

/** Parses a webhook POST body into Inbound messages. Throws on a body that isn't a WABA webhook. */
export function parseWebhook(body: unknown): Inbound[] {
  const p = Payload.parse(body);
  const out: Inbound[] = [];
  for (const e of p.entry)
    for (const c of e.changes) {
      if (c.field !== "messages") continue;
      const names = new Map((c.value.contacts ?? []).map((x) => [x.wa_id, x.profile?.name ?? null]));
      for (const m of c.value.messages ?? []) {
        const base = { id: m.id, from: m.from, name: names.get(m.from) ?? null, at: new Date(Number(m.timestamp) * 1000) };
        const reply = m.interactive?.button_reply ?? m.interactive?.list_reply;
        if (m.type === "text" && m.text) out.push({ ...base, kind: "text", text: m.text.body });
        else if (m.type === "image" && m.image)
          out.push({ ...base, kind: "image", mediaId: m.image.id, mimeType: m.image.mime_type ?? "image/jpeg", caption: m.image.caption ?? null });
        else if (m.type === "interactive" && reply) out.push({ ...base, kind: "action", actionId: reply.id, title: reply.title });
        else if (m.type === "button" && m.button) out.push({ ...base, kind: "action", actionId: m.button.payload, title: m.button.text });
        else out.push({ ...base, kind: "unsupported", type: m.type });
      }
    }
  return out;
}

/** Inbound survives a JSON round trip through the job queue: revive the Date. */
export function reviveInbound(x: unknown): Inbound {
  const m = x as Inbound & { at: string | Date };
  return { ...m, at: new Date(m.at) } as Inbound;
}

/** Test helper: build a realistic webhook body. */
export function webhookBody(from: string, message: Record<string, unknown>, name = "Test User", at: Date = new Date()) {
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "WABA_ID",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "15550000000", phone_number_id: "PHONE_ID" },
              contacts: [{ wa_id: from, profile: { name } }],
              messages: [{ from, timestamp: String(Math.floor(at.getTime() / 1000)), ...message }],
            },
          },
        ],
      },
    ],
  };
}
