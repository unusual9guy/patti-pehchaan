import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("config", () => {
  it("uses stubs for every missing key in development", () => {
    expect(loadConfig({} as NodeJS.ProcessEnv).stubs).toEqual({ db: true, whatsapp: true, ml: true, storage: true, queue: true, pdf: true });
  });
  it("refuses stubs in production", () => {
    expect(() => loadConfig({ APP_ENV: "production" } as NodeJS.ProcessEnv)).toThrow(/missing real services/);
  });
  it("refuses unreviewed clinical copy in production", () => {
    const env = {
      APP_ENV: "production", DATABASE_URL: "postgres://x", WA_PHONE_NUMBER_ID: "1", WA_ACCESS_TOKEN: "t", WA_APP_SECRET: "s",
      WA_VERIFY_TOKEN: "v", ML_URL: "http://ml", ML_SHARED_SECRET: "m", R2_ACCOUNT_ID: "a", R2_ACCESS_KEY_ID: "k", R2_SECRET_ACCESS_KEY: "s",
    } as NodeJS.ProcessEnv;
    expect(() => loadConfig(env)).toThrow(/pdf/);
    const real = { ...env, PDF_RENDERER: "chromium" };
    expect(() => loadConfig(real)).toThrow(/pharmacist review/);
    expect(loadConfig({ ...real, ALLOW_UNREVIEWED_COPY: "true" }).stubs.db).toBe(false);
  });
});
