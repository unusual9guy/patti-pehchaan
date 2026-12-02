import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { ExtractResponse, IdentifyResponse } from "@pp/shared";
import type { IdentifyCandidateInput, ImageInput, MlClient } from "../ports.js";

const require = createRequire(import.meta.url);
const TH = JSON.parse(readFileSync(require.resolve("@pp/shared/config/identifier.json"), "utf8")) as {
  t_answer: number;
  margin: number;
  t_none: number;
};

const ok = { brand_name: 0.97, salts: 0.95, strength: 0.95, batch_number: 0.9, expiry: 0.93, manufacturer: 0.88 };
const clean = { blurry: false, glare: false, cropped: false };
const fields = (f: Partial<ExtractResponse["fields"]>): ExtractResponse["fields"] => ({
  brand_name: null, salts: [], strength: null, dosage_form: null, batch_number: null, expiry_raw: null,
  expiry_month: null, mfg_month: null, manufacturer: null, mrp_inr: null, is_cut_piece: false, h2_qr_present: false, ...f,
});

/**
 * Already-finalised ExtractResponses mirroring services/ml/fixtures/extract/*.json after postprocess.
 * Pick one by putting `PP_FIXTURE:<name>` in the image bytes (default: Telma 40).
 */
export const FAKE_EXTRACTIONS: Record<string, ExtractResponse> = {
  default: {
    fields: fields({
      brand_name: "Telma 40", salts: [{ name: "Telmisartan", strength: "40 mg" }], strength: "40 mg", dosage_form: "tablet",
      batch_number: "18240157", expiry_raw: "EXP. 08/2027", expiry_month: "2027-08", mfg_month: "2025-09", manufacturer: "Glenmark Pharmaceuticals Ltd.",
    }),
    confidences: ok, image_quality: clean, needs_retake_reason: null, model: "fake-ml", latency_ms: 1,
  },
  dolo: {
    fields: fields({
      brand_name: "Dolo-650", salts: [{ name: "Paracetamol", strength: "650 mg" }], strength: "650 mg", dosage_form: "tablet",
      batch_number: "DOBS3975", expiry_raw: "EXP. DEC. 26", expiry_month: "2026-12", mfg_month: "2024-01", manufacturer: "Micro Labs Ltd.",
    }),
    confidences: ok, image_quality: clean, needs_retake_reason: null, model: "fake-ml", latency_ms: 1,
  },
  expired: {
    fields: fields({
      brand_name: "Pan 40", salts: [{ name: "Pantoprazole", strength: "40 mg" }], strength: "40 mg", dosage_form: "tablet",
      batch_number: "PX1102", expiry_raw: "EXP. 03/2026", expiry_month: "2026-03", manufacturer: "Alkem Laboratories Ltd.",
    }),
    confidences: ok, image_quality: clean, needs_retake_reason: null, model: "fake-ml", latency_ms: 1,
  },
  blurry: {
    fields: fields({}), confidences: { ...ok, brand_name: 0.2, expiry: 0.1 }, image_quality: { ...clean, blurry: true },
    needs_retake_reason: "blurry", model: "fake-ml", latency_ms: 1,
  },
  cut_piece: {
    fields: fields({ brand_name: "Telma 40", is_cut_piece: true }), confidences: { ...ok, expiry: 0 }, image_quality: clean,
    needs_retake_reason: "cut_piece_missing_details", model: "fake-ml", latency_ms: 1,
  },
  not_medicine: {
    fields: fields({}), confidences: { ...ok, brand_name: 0, salts: 0 }, image_quality: clean,
    needs_retake_reason: "not_medicine", model: "fake-ml", latency_ms: 1,
  },
};

const MARKER = /PP_FIXTURE:([a-z0-9_-]+)/;

/** In-process ML for tests and local dev. Same contract and same decision rule as services/ml stubs. */
export class FakeMl implements MlClient {
  calls = { extract: 0, embed: 0, identify: 0 };

  async extract(images: ImageInput[]): Promise<ExtractResponse> {
    this.calls.extract++;
    const name = MARKER.exec(Buffer.from(images[0]!.bytes).toString("latin1"))?.[1] ?? "default";
    const r = FAKE_EXTRACTIONS[name] ?? FAKE_EXTRACTIONS.default!;
    return structuredClone(r);
  }

  /** Byte histogram, L2-normalised, padded to 1408 (same as pp_ml/embedding/stub.py). Not a visual model. */
  async embed(image: ImageInput) {
    this.calls.embed++;
    return { model: "fake-byte-histogram", embedding: byteHistogram(image.bytes) };
  }

  async identify(_query: ImageInput, candidates: IdentifyCandidateInput[]): Promise<IdentifyResponse> {
    this.calls.identify++;
    const sorted = [...candidates].sort((a, b) => b.knnScore - a.knnScore);
    const top = sorted[0]?.knnScore ?? null;
    const second = sorted[1]?.knnScore ?? 0;
    const margin = top === null ? null : top - second;
    let decision: IdentifyResponse["decision"] = "ask_chemist";
    if (top === null || top < TH.t_none) decision = "not_in_cabinet";
    else if (top >= TH.t_answer && margin !== null && margin >= TH.margin) decision = "answer";
    return {
      decision,
      medicine_id: decision === "answer" ? sorted[0]!.medicineId : null,
      top_score: top,
      margin,
      candidates: sorted.map((c) => ({ medicine_id: c.medicineId, knn_score: c.knnScore, rerank_score: null, score: c.knnScore })),
      thresholds: { t_answer: TH.t_answer, margin: TH.margin, t_none: TH.t_none },
    };
  }
}

export function byteHistogram(bytes: Uint8Array, dim = 1408): number[] {
  const h = new Array<number>(256).fill(0);
  for (const b of bytes) h[b]!++;
  const norm = Math.sqrt(h.reduce((s, v) => s + v * v, 0)) || 1;
  return [...h.map((v) => v / norm), ...new Array<number>(dim - 256).fill(0)];
}

export const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
