import { buildLabelModel, localDate, renderLabelSheetHtml } from "@pp/shared";
import { z } from "zod";
import { maskPhone, send, type Deps } from "../context.js";

const LabelJob = z.object({ householdId: z.string().uuid(), jobId: z.string().uuid() });

const SIGNED_URL_TTL_S = 3600;
const FILENAME = "pehchaan-labels.pdf";

/**
 * label.render: models for the patient's active medicines -> A4 PDF -> R2 households/<hh>/labels/<job>.pdf
 * -> WhatsApp document to the requester. Failures set status failed + error and rethrow so the queue retries.
 */
export async function labelRenderJob(d: Deps, data: unknown): Promise<void> {
  const { householdId, jobId } = LabelJob.parse(data);
  const job = await d.repo.labelJob(householdId, jobId);
  if (!job || job.status === "sent") return;

  let to: string | null = null;
  try {
    to = job.phone;
    if (!to) throw new Error("label job has no requester phone");
    const meds = await d.repo.labelMedicines(householdId, job.patient_id, job.medicine_ids);
    if (!meds.length) throw new Error("no active medicines to label");

    const today = localDate(d.clock.now(), job.timezone);
    const base = d.config.PUBLIC_BASE_URL.replace(/\/+$/, "");
    const models = [];
    for (const m of meds) {
      const token = await d.repo.mintQrToken(householdId, m.id);
      models.push({
        ...buildLabelModel({
          medicine: { displayName: m.display_name, strength: m.strength, purposeLabel: m.purpose_label },
          strip: { expiryMonth: m.expiry_month },
          schedule: m.slots ? { slots: m.slots, frequency: m.frequency ?? { kind: "daily" } } : null,
          language: job.language,
          today,
        }),
        qrPayload: `${base}/q/${token}`,
      });
    }
    const html = renderLabelSheetHtml(models, meds.map((m) => job.copies[m.id] ?? 1), job.language);
    const pdf = await d.pdf.render(html);

    const r2Key = `households/${householdId}/labels/${jobId}.pdf`;
    await d.store.put(r2Key, pdf, "application/pdf");
    await d.repo.setLabelJobStatus(householdId, jobId, "rendered", { r2Key });

    const url = await d.store.signedUrl(r2Key, SIGNED_URL_TTL_S);
    if (!(await send(d, to, { kind: "document", url, filename: FILENAME }, householdId))) throw new Error("whatsapp document send failed");
    await d.repo.setLabelJobStatus(householdId, jobId, "sent");
    d.log.info("label.render sent", { jobId, to: maskPhone(to), medicines: meds.length });
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await d.repo.setLabelJobStatus(householdId, jobId, "failed", { error });
    d.log.error("label.render failed", { jobId, ...(to ? { to: maskPhone(to) } : {}), error });
    throw e;
  }
}
