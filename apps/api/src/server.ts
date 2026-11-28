import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { buildDeps } from "./deps.js";
import { MemoryQueue } from "./adapters/queue.js";
import { registerWorkers } from "./jobs/register.js";

const config = loadConfig();
const d = await buildDeps(config);
// With no DATABASE_URL there is no pg-boss, so the web process runs the in-memory queue itself.
if (d.queue instanceof MemoryQueue) {
  await registerWorkers(d, { schedules: false });
  const q = d.queue;
  setInterval(() => void q.drain().catch((e) => d.log.error("drain failed", { error: String(e) })), 500);
}
serve({ fetch: createApp(d).fetch, port: config.PORT }, (i) => d.log.info("api listening", { port: i.port }));
