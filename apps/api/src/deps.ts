import { CloudWhatsApp } from "./adapters/whatsapp-cloud.js";
import { FakeWhatsApp } from "./adapters/whatsapp-fake.js";
import { HttpMl } from "./adapters/ml-http.js";
import { FakeMl } from "./adapters/ml-fake.js";
import { BossQueue, MemoryQueue } from "./adapters/queue.js";
import { ChromiumPdf } from "./adapters/pdf-chromium.js";
import { FakePdf } from "./adapters/pdf-fake.js";
import { MemoryStore, R2Store } from "./adapters/storage.js";
import type { PdfRenderer } from "./ports.js";
import type { Config } from "./config.js";
import { consoleLog, type Deps, type Log } from "./context.js";
import { pgliteDb } from "./db/pglite.js";
import { postgresDb } from "./db/postgres.js";
import { Repo } from "./repo.js";

/** Wires real adapters where keys exist, local fakes otherwise (see Config.stubs). */
export async function buildDeps(config: Config, log: Log = consoleLog): Promise<Deps & { pdf: PdfRenderer }> {
  const clock = { now: () => new Date() };
  const db = config.DATABASE_URL ? postgresDb(config.DATABASE_URL) : (await pgliteDb(config.PGLITE_DIR)).db;
  const wa = config.stubs.whatsapp
    ? new FakeWhatsApp()
    : new CloudWhatsApp({ phoneNumberId: config.WA_PHONE_NUMBER_ID!, token: config.WA_ACCESS_TOKEN!, version: config.WA_GRAPH_VERSION });
  const ml = config.ML_URL ? new HttpMl({ url: config.ML_URL, secret: config.ML_SHARED_SECRET, timeoutMs: config.ML_TIMEOUT_MS }) : new FakeMl();
  const store = config.stubs.storage
    ? new MemoryStore()
    : new R2Store({ accountId: config.R2_ACCOUNT_ID!, accessKeyId: config.R2_ACCESS_KEY_ID!, secretAccessKey: config.R2_SECRET_ACCESS_KEY!, bucket: config.R2_BUCKET });
  const queue = config.DATABASE_URL ? await BossQueue.start(config.DATABASE_URL) : new MemoryQueue(clock.now);
  const pdf = config.PDF_RENDERER === "chromium" ? new ChromiumPdf({ executablePath: config.PDF_CHROMIUM_PATH }) : new FakePdf();
  const on = Object.entries(config.stubs).filter(([, v]) => v).map(([k]) => k);
  if (on.length) log.warn("running with local stubs", { stubs: on });
  return { config, repo: new Repo(db), wa, ml, store, queue, clock, log, pdf };
}
