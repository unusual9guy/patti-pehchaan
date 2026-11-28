import { z } from "zod";

/**
 * Mirrors services/ml/pp_ml/schemas.py (ExtractResponse). Keep both in sync;
 * test/extraction-contract.test.ts parses the ML fixture with this schema.
 */
export const RETAKE_REASONS = [
  "blurry",
  "glare",
  "cropped",
  "not_medicine",
  "cut_piece_missing_details",
  "unreadable",
] as const;
export type RetakeReason = (typeof RETAKE_REASONS)[number];

const conf = z.number().min(0).max(1);

export const SaltSchema = z.object({ name: z.string(), strength: z.string().nullable() });

export const ExtractionFieldsSchema = z.object({
  brand_name: z.string().nullable(),
  salts: z.array(SaltSchema),
  strength: z.string().nullable(),
  dosage_form: z.string().nullable(),
  batch_number: z.string().nullable(),
  expiry_raw: z.string().nullable(),
  expiry_month: z.string().regex(/^\d{4}-\d{2}$/).nullable(), // normalized YYYY-MM
  mfg_month: z.string().regex(/^\d{4}-\d{2}$/).nullable(),
  manufacturer: z.string().nullable(),
  mrp_inr: z.number().nullable(),
  is_cut_piece: z.boolean(),
  h2_qr_present: z.boolean(),
});
export type ExtractionFields = z.infer<typeof ExtractionFieldsSchema>;

export const ExtractResponseSchema = z.object({
  fields: ExtractionFieldsSchema,
  confidences: z.object({
    brand_name: conf,
    salts: conf,
    strength: conf,
    batch_number: conf,
    expiry: conf,
    manufacturer: conf,
  }),
  image_quality: z.object({ blurry: z.boolean(), glare: z.boolean(), cropped: z.boolean() }),
  needs_retake_reason: z.enum(RETAKE_REASONS).nullable(),
  model: z.string(),
  latency_ms: z.number().int().nonnegative(),
});
export type ExtractResponse = z.infer<typeof ExtractResponseSchema>;

export const EmbedResponseSchema = z.object({
  model: z.string(),
  dim: z.number().int().positive(),
  embedding: z.array(z.number()),
});
export type EmbedResponse = z.infer<typeof EmbedResponseSchema>;

export const IdentifyCandidateSchema = z.object({
  medicine_id: z.string(),
  knn_score: z.number(),
  rerank_score: z.number().nullable(),
  score: z.number(),
});
export const IdentifyResponseSchema = z.object({
  decision: z.enum(["answer", "ask_chemist", "not_in_cabinet"]),
  medicine_id: z.string().nullable(),
  top_score: z.number().nullable(),
  margin: z.number().nullable(),
  candidates: z.array(IdentifyCandidateSchema),
  thresholds: z.object({ t_answer: z.number(), margin: z.number(), t_none: z.number() }),
});
export type IdentifyResponse = z.infer<typeof IdentifyResponseSchema>;
