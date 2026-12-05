import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { TEMPLATES, type Language, type TemplateName } from "@pp/shared";
import type { Config } from "./config.js";
import type { Clock, JobQueue, MediaStore, MlClient, OutMsg, PdfRenderer, WhatsAppClient } from "./ports.js";
import type { Repo } from "./repo.js";

const require = createRequire(import.meta.url);
export const IDENTIFIER = JSON.parse(readFileSync(require.resolve("@pp/shared/config/identifier.json"), "utf8")) as {
  t_answer: number;
  margin: number;
  t_none: number;
  knn_k: number;
  rerank_top_n: number;
};

export interface Log {
  info(msg: string, extra?: Record<string, unknown>): void;
  warn(msg: string, extra?: Record<string, unknown>): void;
  error(msg: string, extra?: Record<string, unknown>): void;
}

/** JSON lines. Never log message bodies, image bytes or full phone numbers (PII). */
export const consoleLog: Log = {
  info: (msg, extra) => console.info(JSON.stringify({ level: "info", msg, ...extra })),
  warn: (msg, extra) => console.warn(JSON.stringify({ level: "warn", msg, ...extra })),
  error: (msg, extra) => console.error(JSON.stringify({ level: "error", msg, ...extra })),
};
export const silentLog: Log = { info() {}, warn() {}, error() {} };

/** Last 4 digits only, for logs. */
export const maskPhone = (p: string) => `…${p.slice(-4)}`;

export interface Deps {
  config: Config;
  repo: Repo;
  wa: WhatsAppClient;
  ml: MlClient;
  store: MediaStore;
  pdf: PdfRenderer;
  queue: JobQueue;
  clock: Clock;
  log: Log;
}


/** Sends + logs to outbound_messages. A failed send is logged and swallowed (the caller carries on). */
export async function send(d: Deps, to: string, msg: OutMsg, householdId: string | null): Promise<boolean> {
  try {
    const { waMessageId } = await d.wa.send(to, msg);
    await d.repo.logOutbound({ householdId, to, kind: msg.kind, templateName: msg.kind === "template" ? msg.name : null, payload: msg, waMessageId });
    return true;
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    d.log.error("send failed", { to: maskPhone(to), kind: msg.kind, error });
    await d.repo.logOutbound({ householdId, to, kind: msg.kind, templateName: msg.kind === "template" ? msg.name : null, payload: msg, waMessageId: null, error });
    return false;
  }
}

/** Inside Meta's 24 h customer-service window -> free-form message allowed; outside -> approved template only. */
export async function inSessionWindow(d: Deps, phone: string): Promise<boolean> {
  const last = await d.repo.lastInboundAt(phone);
  return !!last && d.clock.now().getTime() - new Date(last).getTime() < 24 * 3600 * 1000;
}

/** Business-initiated message: session text/buttons when the window is open, else the template. */
export async function notify(
  d: Deps,
  a: { to: string; householdId: string; language: Language; session: OutMsg; template: TemplateName; params: Record<string, string | number>; quickReplies?: string[] },
): Promise<boolean> {
  if (await inSessionWindow(d, a.to)) return send(d, a.to, a.session, a.householdId);
  const bodyParams = TEMPLATES[a.template].params.map((k) => String(a.params[k] ?? "").replace(/\s*\n\s*/g, "; "));
  return send(d, a.to, { kind: "template", name: a.template, language: a.language, bodyParams, ...(a.quickReplies ? { quickReplyPayloads: a.quickReplies } : {}) }, a.householdId);
}
