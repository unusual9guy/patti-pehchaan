import { FakeMl } from "../src/adapters/ml-fake.js";
import { FakePdf } from "../src/adapters/pdf-fake.js";
import { MemoryQueue } from "../src/adapters/queue.js";
import { MemoryStore } from "../src/adapters/storage.js";
import { FakeWhatsApp, renderText } from "../src/adapters/whatsapp-fake.js";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { silentLog, type Deps } from "../src/context.js";
import { pgliteDb } from "../src/db/pglite.js";
import { registerWorkers } from "../src/jobs/register.js";
import { Repo } from "../src/repo.js";
import { signBody, webhookBody } from "../src/whatsapp/webhook.js";

export const SECRET = "test-app-secret";

/** The whole backend in-process: PGlite with real migrations, fake WhatsApp/ML/R2, deterministic queue + clock. */
export async function harness(start = "2026-11-28T03:00:00Z") {
  let now = new Date(start);
  const clock = { now: () => now };
  const { db, raw } = await pgliteDb();
  const wa = new FakeWhatsApp();
  const ml = new FakeMl();
  const store = new MemoryStore();
  const queue = new MemoryQueue(clock.now);
  const config = loadConfig({ APP_ENV: "test", WA_APP_SECRET: SECRET } as NodeJS.ProcessEnv);
  const d: Deps = { config, repo: new Repo(db), wa, ml, store, queue, clock, log: silentLog, pdf: new FakePdf() };
  await registerWorkers(d, { schedules: false });
  const app = createApp(d);
  let n = 0;

  async function post(from: string, message: Record<string, unknown>, name = "Asha") {
    const raw = JSON.stringify(webhookBody(from, { id: `wamid.in.${++n}`, ...message }, name, now));
    const res = await app.request("/webhooks/whatsapp", {
      method: "POST",
      headers: { "content-type": "application/json", "x-hub-signature-256": signBody(raw, SECRET) },
      body: raw,
    });
    await queue.drain();
    return res;
  }

  return {
    d, db, raw, wa, ml, store, queue, app,
    setNow: (iso: string) => void (now = new Date(iso)),
    text: (from: string, body: string) => post(from, { type: "text", text: { body } }),
    tap: (from: string, id: string, title = "x") => post(from, { type: "interactive", interactive: { type: "button_reply", button_reply: { id, title } } }),
    pick: (from: string, id: string, title = "x") => post(from, { type: "interactive", interactive: { type: "list_reply", list_reply: { id, title } } }),
    photo: (from: string, fixture: string, caption?: string, extra = "") => {
      const mediaId = `media-${++n}`;
      wa.addMedia(mediaId, new TextEncoder().encode(`\xff\xd8 fake jpeg PP_FIXTURE:${fixture} ${extra}`));
      return post(from, { type: "image", image: { id: mediaId, mime_type: "image/jpeg", ...(caption ? { caption } : {}) } });
    },
    lastText: (to: string) => {
      const m = wa.last(to);
      return m ? renderText(m) : "";
    },
    /** Button/list ids of the last interactive message to `to`. */
    lastIds: (to: string): string[] => {
      const m = wa.sent.filter((s) => s.to === to && (s.msg.kind === "buttons" || s.msg.kind === "list")).at(-1)?.msg;
      if (m?.kind === "buttons") return m.buttons.map((b) => b.id);
      if (m?.kind === "list") return m.rows.map((r) => r.id);
      return [];
    },
    async onboard(phone: string, lang: "en" | "hi" | "bn" = "en") {
      await this.text(phone, "hi");
      await this.tap(phone, `lang:${lang}`);
      await this.tap(phone, "consent:yes");
    },
    async close() {
      await db.close();
    },
  };
}
