import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { MediaStore } from "../ports.js";

/** Cloudflare R2 via its S3 API. Private bucket; reads go through short-lived signed URLs only. */
export class R2Store implements MediaStore {
  private s3: S3Client;
  constructor(private readonly o: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string }) {
    this.s3 = new S3Client({
      region: "auto",
      endpoint: `https://${o.accountId}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: o.accessKeyId, secretAccessKey: o.secretAccessKey },
    });
  }
  async put(key: string, bytes: Uint8Array, mimeType: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.o.bucket, Key: key, Body: bytes, ContentType: mimeType }));
  }
  async get(key: string) {
    const r = await this.s3.send(new GetObjectCommand({ Bucket: this.o.bucket, Key: key }));
    return new Uint8Array(await r.Body!.transformToByteArray());
  }
  async signedUrl(key: string, ttlSeconds: number) {
    return getSignedUrl(this.s3, new GetObjectCommand({ Bucket: this.o.bucket, Key: key }), { expiresIn: ttlSeconds });
  }
}

export class MemoryStore implements MediaStore {
  readonly objects = new Map<string, { bytes: Uint8Array; mimeType: string }>();
  async put(key: string, bytes: Uint8Array, mimeType: string) {
    this.objects.set(key, { bytes, mimeType });
  }
  async get(key: string) {
    const o = this.objects.get(key);
    if (!o) throw new Error(`no object ${key}`);
    return o.bytes;
  }
  async signedUrl(key: string) {
    return `memory://${key}`;
  }
}

/** Key layout: households/<household_id>/<kind>/<uuid>.<ext>. No phone numbers or names in keys. */
export function mediaKey(householdId: string, kind: "strips" | "queries", id: string, mimeType: string): string {
  const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  return `households/${householdId}/${kind}/${id}.${ext}`;
}
