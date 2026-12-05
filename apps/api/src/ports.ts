/**
 * Boundaries to the outside world. Each has a real adapter and a local fake (src/adapters).
 * Diagrams: docs/diagrams/architecture.md names these interfaces on every edge.
 */
import type { ExtractResponse, IdentifyResponse, Language } from "@pp/shared";

export interface Clock {
  now(): Date;
}

// ---------- WhatsApp ----------
export type OutMsg =
  | { kind: "text"; body: string }
  | { kind: "buttons"; body: string; buttons: { id: string; title: string }[] }
  | { kind: "list"; body: string; button: string; rows: { id: string; title: string; description?: string }[] }
  | {
      kind: "template";
      name: string;
      language: Language;
      bodyParams: string[];
      quickReplyPayloads?: string[];
    }
  | { kind: "document"; url: string; filename: string; caption?: string };

export interface MediaBlob {
  bytes: Uint8Array;
  mimeType: string;
  sha256: string;
}

export interface WhatsAppClient {
  send(to: string, msg: OutMsg): Promise<{ waMessageId: string }>;
  fetchMedia(mediaId: string): Promise<MediaBlob>;
}

// ---------- Object storage (R2) ----------
export interface MediaStore {
  put(key: string, bytes: Uint8Array, mimeType: string): Promise<void>;
  get(key: string): Promise<Uint8Array>;
  signedUrl(key: string, ttlSeconds: number): Promise<string>;
}

// ---------- ML service ----------
export interface ImageInput {
  bytes: Uint8Array;
  mimeType: string;
  viewHint?: "front" | "back" | "box" | "prescription" | "piece" | "loose_tablet" | "unknown";
}

export interface IdentifyCandidateInput {
  medicineId: string;
  knnScore: number;
  referenceImages: ImageInput[];
}

export interface MlClient {
  extract(images: ImageInput[]): Promise<ExtractResponse>;
  embed(image: ImageInput): Promise<{ model: string; embedding: number[] }>;
  identify(query: ImageInput, candidates: IdentifyCandidateInput[]): Promise<IdentifyResponse>;
}

// ---------- PDF (label sheets) ----------
export interface PdfRenderer {
  /** Self-contained HTML (see renderLabelSheetHtml) -> A4 PDF bytes. */
  render(html: string): Promise<Uint8Array>;
}

// ---------- Jobs ----------
export const JOBS = {
  inbound: "wa.inbound", // process one webhook message
  embed: "image.embed", // embed a reference image
  expandDay: "dose.expand_day", // expand schedules into dose_events for a date
  reminder: "reminder.send", // send one slot reminder to a patient
  escalate: "dose.escalate", // tell caregivers about an unconfirmed dose
  expiryScan: "alerts.expiry_scan", // daily expiry + refill scan
  digest: "digest.weekly", // weekly caregiver digest
  labelRender: "label.render", // render a label sheet PDF and send it as a WhatsApp document
} as const;
export type JobName = (typeof JOBS)[keyof typeof JOBS];

export interface SendOptions {
  startAfter?: Date;
  singletonKey?: string;
  retryLimit?: number;
}

export interface JobQueue {
  send(name: JobName, data: object, opts?: SendOptions): Promise<void>;
  work(name: JobName, handler: (data: unknown) => Promise<void>): Promise<void>;
  schedule(name: JobName, cron: string, data: object, tz: string): Promise<void>;
}
