import {
  EmbedResponseSchema,
  ExtractResponseSchema,
  IdentifyResponseSchema,
  type ExtractResponse,
  type IdentifyResponse,
} from "@pp/shared";
import type { IdentifyCandidateInput, ImageInput, MlClient } from "../ports.js";

const b64 = (i: ImageInput) => ({ b64: Buffer.from(i.bytes).toString("base64"), mime_type: i.mimeType, view_hint: i.viewHint ?? "unknown" });

/** services/ml over HTTP. Auth: Bearer ML_SHARED_SECRET. Every response is zod-validated. */
export class HttpMl implements MlClient {
  constructor(private readonly o: { url: string; secret: string; timeoutMs: number; fetch?: typeof fetch }) {}

  private async post(path: string, body: unknown): Promise<unknown> {
    const res = await (this.o.fetch ?? fetch)(`${this.o.url.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.o.secret}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.o.timeoutMs),
    });
    if (!res.ok) throw new Error(`ml ${path} -> ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  }

  async extract(images: ImageInput[]): Promise<ExtractResponse> {
    return ExtractResponseSchema.parse(await this.post("/v1/extract", { images: images.map(b64) }));
  }

  async embed(image: ImageInput) {
    const r = EmbedResponseSchema.parse(await this.post("/v1/embed", { image: b64(image) }));
    return { model: r.model, embedding: r.embedding };
  }

  async identify(query: ImageInput, candidates: IdentifyCandidateInput[]): Promise<IdentifyResponse> {
    return IdentifyResponseSchema.parse(
      await this.post("/v1/identify", {
        query_image: b64(query),
        candidates: candidates.map((c) => ({ medicine_id: c.medicineId, knn_score: c.knnScore, reference_images: c.referenceImages.map(b64) })),
      }),
    );
  }
}
