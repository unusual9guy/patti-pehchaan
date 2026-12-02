import { describe, expect, it } from "vitest";
import { toGraphPayload } from "../src/adapters/whatsapp-cloud.js";
import { parseWebhook, signBody, verifySignature, webhookBody } from "../src/whatsapp/webhook.js";

describe("webhook signature", () => {
  it("accepts the right HMAC and rejects anything else", () => {
    const raw = '{"a":1}';
    const sig = signBody(raw, "s3cret");
    expect(verifySignature(raw, sig, "s3cret")).toBe(true);
    expect(verifySignature(raw + " ", sig, "s3cret")).toBe(false);
    expect(verifySignature(raw, sig, "other")).toBe(false);
    expect(verifySignature(raw, undefined, "s3cret")).toBe(false);
    expect(verifySignature(raw, "sha256=zz", "s3cret")).toBe(false);
  });
});

describe("parseWebhook", () => {
  const at = new Date("2026-11-28T03:00:00Z");
  it("maps text, image, button, list and template quick-reply messages", () => {
    const one = (m: Record<string, unknown>) => parseWebhook(webhookBody("919830012345", { id: "w1", ...m }, "Asha", at))[0]!;
    expect(one({ type: "text", text: { body: "hi" } })).toMatchObject({ kind: "text", text: "hi", from: "919830012345", name: "Asha", at });
    expect(one({ type: "image", image: { id: "M1", mime_type: "image/jpeg", caption: "what is this" } })).toMatchObject({ kind: "image", mediaId: "M1", caption: "what is this" });
    expect(one({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: "confirm:x", title: "Yes" } } })).toMatchObject({ kind: "action", actionId: "confirm:x" });
    expect(one({ type: "interactive", interactive: { type: "list_reply", list_reply: { id: "slots:x:night", title: "Night" } } })).toMatchObject({ kind: "action", actionId: "slots:x:night" });
    expect(one({ type: "button", button: { payload: "dose:taken:abc", text: "Taken" } })).toMatchObject({ kind: "action", actionId: "dose:taken:abc" });
    expect(one({ type: "sticker", sticker: { id: "S" } })).toMatchObject({ kind: "unsupported", type: "sticker" });
  });
  it("ignores status-only batches and rejects non-WABA bodies", () => {
    const status = { object: "whatsapp_business_account", entry: [{ changes: [{ field: "messages", value: { statuses: [{ id: "x" }] } }] }] };
    expect(parseWebhook(status)).toEqual([]);
    expect(() => parseWebhook({ object: "page" })).toThrow();
  });
});

describe("Graph API payloads", () => {
  it("builds interactive buttons, lists and templates", () => {
    expect(toGraphPayload("91", { kind: "buttons", body: "b", buttons: [{ id: "a", title: "A" }] })).toMatchObject({
      type: "interactive",
      interactive: { type: "button", action: { buttons: [{ type: "reply", reply: { id: "a", title: "A" } }] } },
    });
    const tpl = toGraphPayload("91", { kind: "template", name: "dose_reminder", language: "hi", bodyParams: ["सुबह", "Asha", "x"], quickReplyPayloads: ["dose:taken:1"] });
    expect(tpl).toMatchObject({ type: "template", template: { name: "dose_reminder", language: { code: "hi" } } });
    expect(JSON.stringify(tpl)).toContain('"sub_type":"quick_reply"');
  });
});
