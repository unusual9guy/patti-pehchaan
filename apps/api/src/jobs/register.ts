import { handleInbound } from "../conversation/engine.js";
import type { Deps } from "../context.js";
import { JOBS } from "../ports.js";
import { reviveInbound } from "../whatsapp/webhook.js";
import { expandAll } from "./doses.js";
import { labelRenderJob } from "./labels.js";
import { digestJob, embedJob, escalateJob, expiryScanJob, reminderJob } from "./handlers.js";

export const TZ = "Asia/Kolkata";

/** Cron schedules (IST). pg-boss runs them once per tick across all workers. */
export const CRONS = [
  { name: JOBS.expandDay, cron: "5 0 * * *" }, // 00:05 daily: close yesterday, expand today
  { name: JOBS.expiryScan, cron: "0 9 * * *" }, // 09:00 daily: expiry + refill alerts
  { name: JOBS.digest, cron: "0 19 * * 0" }, // Sunday 19:00: weekly digest
] as const;

export async function registerWorkers(d: Deps, opts: { schedules?: boolean } = {}) {
  await d.queue.work(JOBS.inbound, (data) => handleInbound(d, reviveInbound(data)));
  await d.queue.work(JOBS.embed, (data) => embedJob(d, data));
  await d.queue.work(JOBS.reminder, (data) => reminderJob(d, data));
  await d.queue.work(JOBS.escalate, (data) => escalateJob(d, data));
  await d.queue.work(JOBS.expandDay, async () => void (await expandAll(d)));
  await d.queue.work(JOBS.expiryScan, async () => void (await expiryScanJob(d)));
  await d.queue.work(JOBS.digest, () => digestJob(d));
  await d.queue.work(JOBS.labelRender, (data) => labelRenderJob(d, data));
  if (opts.schedules !== false) for (const c of CRONS) await d.queue.schedule(c.name, c.cron, {}, TZ);
}
