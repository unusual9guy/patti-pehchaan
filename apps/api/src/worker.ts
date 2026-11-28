import { loadConfig } from "./config.js";
import { buildDeps } from "./deps.js";
import { registerWorkers } from "./jobs/register.js";

/** Separate Cloud Run service (min instances 1): pg-boss workers + IST crons. */
const config = loadConfig();
if (!config.DATABASE_URL) throw new Error("worker needs DATABASE_URL (pg-boss). Locally, `pnpm dev` runs jobs in-process.");
const d = await buildDeps(config);
await registerWorkers(d);
d.log.info("worker started");
