import { Hono } from "hono";
import type { Deps } from "./context.js";
import { maskPhone } from "./context.js";
import { JOBS } from "./ports.js";
import { qrNotFoundHtml, qrPageHtml } from "./public-page.js";
import { parseWebhook, verifySignature } from "./whatsapp/webhook.js";

/**
 * HTTP surface (Cloud Run, asia-south1):
 *   GET  /healthz                       liveness
 *   GET  /webhooks/whatsapp             Meta verification: hub.mode=subscribe, hub.verify_token, hub.challenge
 *   GET  /q/:token                      public medicine page (no login); identical 404 for unknown or revoked tokens
 *   POST /webhooks/whatsapp             X-Hub-Signature-256 required when WA_APP_SECRET is set.
 *                                       Acks 200 fast; each message becomes a wa.inbound job.
 */
export function createApp(d: Deps) {
  const app = new Hono();

  app.get("/healthz", (c) => c.json({ ok: true, stubs: d.config.stubs }));

  app.get("/webhooks/whatsapp", (c) => {
    const q = c.req.query();
    if (q["hub.mode"] === "subscribe" && q["hub.verify_token"] === d.config.WA_VERIFY_TOKEN && q["hub.challenge"])
      return c.text(q["hub.challenge"]);
    return c.text("forbidden", 403);
  });

  app.post("/webhooks/whatsapp", async (c) => {
    const raw = await c.req.text();
    if (d.config.WA_APP_SECRET && !verifySignature(raw, c.req.header("x-hub-signature-256"), d.config.WA_APP_SECRET)) {
      d.log.warn("webhook signature rejected");
      return c.text("bad signature", 401);
    }
    let messages;
    try {
      messages = parseWebhook(JSON.parse(raw));
    } catch {
      return c.text("bad payload", 400);
    }
    for (const m of messages) {
      await d.queue.send(JOBS.inbound, m, { singletonKey: `in:${m.id}` });
      d.log.info("inbound queued", { from: maskPhone(m.from), kind: m.kind });
    }
    return c.text("ok"); // statuses and empty batches also get 200 so Meta stops retrying
  });

  app.get("/q/:token", async (c) => {
    c.header("X-Robots-Tag", "noindex");
    c.header("Cache-Control", "no-store");
    let row;
    try {
      row = await d.repo.qrPage(c.req.param("token"));
    } catch (err) {
      d.log.error("qr page lookup failed", { err: String(err) });
      return c.text("Service unavailable. Try again shortly.", 503);
    }
    if (!row) return c.html(qrNotFoundHtml(), 404);
    return c.html(qrPageHtml(row, d.clock.now()));
  });

  return app;
}
