import { pendingReview } from "@pp/shared";
import { z } from "zod";

/**
 * Every external service is optional: leave its keys empty and a local stub is used, so the whole
 * flow runs with no accounts. APP_ENV=production refuses stubs and unreviewed clinical copy.
 */
const Env = z.object({
  APP_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(8080),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  // Postgres (Supabase). Empty -> embedded PGlite (file or memory) for local dev.
  DATABASE_URL: z.string().optional(),
  PGLITE_DIR: z.string().optional(), // e.g. ./.data/pglite ; unset = in-memory

  // WhatsApp Cloud API (Meta)
  WA_PHONE_NUMBER_ID: z.string().optional(),
  WA_ACCESS_TOKEN: z.string().optional(),
  WA_APP_SECRET: z.string().optional(),
  WA_VERIFY_TOKEN: z.string().default("dev-verify-token"),
  WA_GRAPH_VERSION: z.string().default("v23.0"),

  // Python ML service
  ML_URL: z.string().optional(), // empty -> in-process fake ML (no Python needed)
  ML_SHARED_SECRET: z.string().default("dev-secret"),
  ML_TIMEOUT_MS: z.coerce.number().default(45000),

  // Cloudflare R2 (S3-compatible). Empty -> in-memory store.
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().default("patti-pehchaan-private"),

  // Label-sheet PDFs. "fake" = no browser; "chromium" = playwright-core (PDF_CHROMIUM_PATH or its own install).
  PDF_RENDERER: z.enum(["fake", "chromium"]).default("fake"),
  PDF_CHROMIUM_PATH: z.string().optional(),

  // Origin that QR label links point to, e.g. https://pp.example.in (no trailing slash).
  PUBLIC_BASE_URL: z.string().default("http://localhost:8080"),

  // Behaviour
  CATALOGUE_MIN_SCORE: z.coerce.number().default(0.45),
  ESCALATE_AFTER_MIN: z.coerce.number().default(60),
  SNOOZE_MIN: z.coerce.number().default(30),
  ALLOW_UNREVIEWED_COPY: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

export type Config = z.infer<typeof Env> & {
  stubs: { db: boolean; whatsapp: boolean; ml: boolean; storage: boolean; queue: boolean; pdf: boolean };
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const c = Env.parse(env);
  const stubs = {
    db: !c.DATABASE_URL,
    whatsapp: !(c.WA_PHONE_NUMBER_ID && c.WA_ACCESS_TOKEN),
    ml: !c.ML_URL,
    storage: !(c.R2_ACCOUNT_ID && c.R2_ACCESS_KEY_ID && c.R2_SECRET_ACCESS_KEY),
    queue: !c.DATABASE_URL, // pg-boss needs real Postgres
    pdf: c.PDF_RENDERER !== "chromium",
  };
  if (c.APP_ENV === "production") {
    const on = Object.entries(stubs).filter(([, v]) => v).map(([k]) => k);
    if (on.length) throw new Error(`production config is missing real services for: ${on.join(", ")}`);
    if (!c.WA_APP_SECRET) throw new Error("WA_APP_SECRET is required in production (webhook signatures)");
    if (c.ML_SHARED_SECRET === "dev-secret") throw new Error("ML_SHARED_SECRET must be set in production");
    if (c.WA_VERIFY_TOKEN === "dev-verify-token") throw new Error("WA_VERIFY_TOKEN must be set in production");
    const pending = pendingReview();
    if (pending.length && !c.ALLOW_UNREVIEWED_COPY) {
      throw new Error(`clinical copy awaiting pharmacist review (${pending.length} entries); see docs/copy-review.md`);
    }
  }
  return { ...c, stubs };
}
