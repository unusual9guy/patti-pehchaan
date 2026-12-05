import { PgBoss } from "pg-boss";
import type { JobName, JobQueue, SendOptions } from "../ports.js";

/**
 * In-process queue for tests and local dev. Jobs run when `drain()` is called (deterministic),
 * honouring startAfter against the injected clock. Cron schedules are recorded, not run.
 */
export class MemoryQueue implements JobQueue {
  readonly jobs: { name: JobName; data: object; runAt: Date | null; key?: string }[] = [];
  readonly schedules: { name: JobName; cron: string; data: object; tz: string }[] = [];
  private handlers = new Map<JobName, (d: unknown) => Promise<void>>();
  constructor(private readonly now: () => Date) {}

  async send(name: JobName, data: object, opts: SendOptions = {}) {
    if (opts.singletonKey && this.jobs.some((j) => j.name === name && j.key === opts.singletonKey)) return;
    this.jobs.push({ name, data, runAt: opts.startAfter ?? null, ...(opts.singletonKey ? { key: opts.singletonKey } : {}) });
  }
  async work(name: JobName, handler: (d: unknown) => Promise<void>) {
    this.handlers.set(name, handler);
  }
  async schedule(name: JobName, cron: string, data: object, tz: string) {
    this.schedules.push({ name, cron, data, tz });
  }

  /** Run every due job (including ones enqueued while draining). Returns how many ran. */
  async drain(only?: JobName[]): Promise<number> {
    let ran = 0;
    for (;;) {
      const i = this.jobs.findIndex((j) => (!only || only.includes(j.name)) && (!j.runAt || j.runAt <= this.now()));
      if (i < 0) return ran;
      const [job] = this.jobs.splice(i, 1);
      const h = this.handlers.get(job!.name);
      if (!h) throw new Error(`no worker for ${job!.name}`);
      await h(job!.data);
      ran++;
    }
  }

  pending(name?: JobName) {
    return this.jobs.filter((j) => !name || j.name === name);
  }
}

/** Retry policy per job (pg-boss): retries with exponential backoff; expireInSeconds is the per-attempt timeout. */
export const JOB_POLICY: Record<JobName, { retryLimit: number; retryDelay: number; expireInSeconds: number }> = {
  "wa.inbound": { retryLimit: 3, retryDelay: 5, expireInSeconds: 120 },
  "image.embed": { retryLimit: 5, retryDelay: 30, expireInSeconds: 120 },
  "dose.expand_day": { retryLimit: 3, retryDelay: 60, expireInSeconds: 300 },
  "reminder.send": { retryLimit: 3, retryDelay: 20, expireInSeconds: 60 },
  "dose.escalate": { retryLimit: 3, retryDelay: 20, expireInSeconds: 60 },
  "alerts.expiry_scan": { retryLimit: 2, retryDelay: 300, expireInSeconds: 900 },
  "digest.weekly": { retryLimit: 2, retryDelay: 300, expireInSeconds: 900 },
  "label.render": { retryLimit: 3, retryDelay: 30, expireInSeconds: 180 },
};

/** pg-boss on the same Supabase Postgres (schema `pgboss`). Needs a direct or session-pooler URL. */
export class BossQueue implements JobQueue {
  private created = new Set<string>();
  constructor(private readonly boss: PgBoss) {}

  static async start(databaseUrl: string): Promise<BossQueue> {
    const boss = new PgBoss({ connectionString: databaseUrl, schema: "pgboss" });
    boss.on("error", (e: unknown) => console.error("pg-boss", e));
    await boss.start();
    return new BossQueue(boss);
  }

  private async ensure(name: JobName) {
    if (this.created.has(name)) return;
    const p = JOB_POLICY[name];
    await this.boss.createQueue(name, { retryLimit: p.retryLimit, retryDelay: p.retryDelay, retryBackoff: true, expireInSeconds: p.expireInSeconds });
    this.created.add(name);
  }

  async send(name: JobName, data: object, opts: SendOptions = {}) {
    await this.ensure(name);
    await this.boss.send(name, data, {
      ...(opts.startAfter ? { startAfter: opts.startAfter } : {}),
      ...(opts.singletonKey ? { singletonKey: opts.singletonKey } : {}),
      ...(opts.retryLimit !== undefined ? { retryLimit: opts.retryLimit } : {}),
    });
  }

  async work(name: JobName, handler: (d: unknown) => Promise<void>) {
    await this.ensure(name);
    await this.boss.work(name, async (jobs) => {
      for (const j of jobs) await handler(j.data);
    });
  }

  async schedule(name: JobName, cron: string, data: object, tz: string) {
    await this.ensure(name);
    await this.boss.schedule(name, cron, data, { tz });
  }

  async stop() {
    await this.boss.stop();
  }
}
