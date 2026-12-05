/**
 * All SQL lives here. Runs as the service role (bypasses RLS), so EVERY household-scoped query
 * filters by household_id explicitly. Table/column names match supabase/migrations exactly.
 */
import { randomBytes } from "node:crypto";
import type { ExtractResponse, Food, Frequency, Language, ScheduleSlot, Slot } from "@pp/shared";
import { type Db, pgTextArray, pgVector } from "./db/db.js";

export interface ConversationRow {
  phone: string;
  household_id: string | null;
  member_id: string | null;
  state: string;
  context: Record<string, unknown>;
  language: Language | null;
  last_inbound_at: Date | null;
}

export interface PatientRow {
  id: string;
  household_id: string;
  name: string;
  phone: string | null;
  language: Language;
  timezone: string;
  slot_times: Record<Slot, string>;
  quiet_hours: { start: string; end: string };
  consent_state: string;
}

export interface MedicineView {
  medicine_id: string;
  household_id: string;
  patient_id: string;
  display_name: string;
  strength: string | null;
  salts: string[];
  status: string;
  strip_id: string | null;
  batch: string | null;
  expiry_month: string | null; // YYYY-MM-DD (first of month)
  pieces_count: number | null;
}

export interface DoseGroupRow {
  dose_event_id: string;
  patient_id: string;
  household_id: string;
  medicine_id: string;
  display_name: string;
  slot: Slot;
  scheduled_for: Date;
  status: string;
  food: Food;
  quantity: number;
}

export type LabelJobStatus = "queued" | "rendered" | "sent" | "failed";

export class Repo {
  constructor(readonly db: Db) {}

  // ---------------- conversations & message log ----------------

  async getConversation(phone: string): Promise<ConversationRow | null> {
    const r = await this.db.query<ConversationRow>(
      "select phone, household_id, member_id, state, context, language, last_inbound_at from public.conversations where phone = $1",
      [phone],
    );
    return r[0] ?? null;
  }

  async saveConversation(c: Omit<ConversationRow, "last_inbound_at"> & { last_inbound_at?: Date | null }): Promise<void> {
    await this.db.query(
      `insert into public.conversations (phone, household_id, member_id, state, context, language, last_inbound_at, updated_at)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7::timestamptz, now())
       on conflict (phone) do update set household_id = excluded.household_id, member_id = excluded.member_id,
         state = excluded.state, context = excluded.context, language = excluded.language,
         last_inbound_at = coalesce(excluded.last_inbound_at, public.conversations.last_inbound_at), updated_at = now()`,
      [c.phone, c.household_id, c.member_id, c.state, JSON.stringify(c.context), c.language, c.last_inbound_at?.toISOString() ?? null],
    );
  }

  async touchInbound(phone: string, at: Date): Promise<void> {
    await this.db.query(
      `insert into public.conversations (phone, last_inbound_at) values ($1, $2::timestamptz)
       on conflict (phone) do update set last_inbound_at = excluded.last_inbound_at, updated_at = now()`,
      [phone, at.toISOString()],
    );
  }

  async lastInboundAt(phone: string): Promise<Date | null> {
    const r = await this.db.query<{ last_inbound_at: Date | null }>(
      "select last_inbound_at from public.conversations where phone = $1",
      [phone],
    );
    return r[0]?.last_inbound_at ?? null;
  }

  /** true if this webhook message is new (Meta retries deliveries). */
  async recordInbound(waMessageId: string, phone: string, type: string): Promise<boolean> {
    const r = await this.db.query(
      "insert into public.inbound_messages (wa_message_id, phone, type) values ($1, $2, $3) on conflict do nothing returning wa_message_id",
      [waMessageId, phone, type],
    );
    return r.length === 1;
  }

  async logOutbound(o: {
    householdId: string | null;
    to: string;
    kind: string;
    templateName: string | null;
    payload: unknown;
    waMessageId: string | null;
    error?: string;
  }): Promise<void> {
    await this.db.query(
      `insert into public.outbound_messages (household_id, to_phone, kind, template_name, payload, wa_message_id, status, error)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)`,
      [o.householdId, o.to, o.kind, o.templateName, JSON.stringify(o.payload), o.waMessageId, o.error ? "failed" : "sent", o.error ?? null],
    );
  }

  // ---------------- onboarding ----------------

  async createHousehold(a: {
    phone: string;
    displayName: string | null;
    language: Language;
    consentVersion: string;
  }): Promise<{ householdId: string; memberId: string; patientId: string }> {
    return this.db.tx(async (tx) => {
      const [h] = await tx.query<{ id: string }>(
        "insert into public.households (name) values ($1) returning id",
        [a.displayName ? `${a.displayName}'s cabinet` : "My cabinet"],
      );
      const householdId = h!.id;
      const [m] = await tx.query<{ id: string }>(
        `insert into public.members (household_id, phone, display_name, role, language)
         values ($1, $2, $3, 'owner', $4) returning id`,
        [householdId, a.phone, a.displayName, a.language],
      );
      const [p] = await tx.query<{ id: string }>(
        `insert into public.patients (household_id, name, phone, language, consent_state)
         values ($1, $2, $3, $4, 'accepted') returning id`,
        [householdId, a.displayName ?? "Me", a.phone, a.language],
      );
      await tx.query(
        `insert into public.consent_records (household_id, patient_id, version, accepted_at, channel)
         values ($1, $2, $3, now(), 'whatsapp')`,
        [householdId, p!.id, a.consentVersion],
      );
      return { householdId, memberId: m!.id, patientId: p!.id };
    });
  }

  async householdPlan(householdId: string): Promise<"free" | "family"> {
    const r = await this.db.query<{ plan: "free" | "family" }>("select plan from public.households where id = $1", [householdId]);
    return r[0]?.plan ?? "free";
  }

  /** The patient whose phone is the sender, else the household's first patient. */
  async patientForPhone(householdId: string, phone: string): Promise<PatientRow | null> {
    const r = await this.db.query<PatientRow>(
      `select id, household_id, name, phone, language, timezone, slot_times, quiet_hours, consent_state
       from public.patients where household_id = $1
       order by (phone = $2) desc nulls last, created_at asc limit 1`,
      [householdId, phone],
    );
    return r[0] ?? null;
  }

  async patient(patientId: string): Promise<PatientRow | null> {
    const r = await this.db.query<PatientRow>(
      `select id, household_id, name, phone, language, timezone, slot_times, quiet_hours, consent_state
       from public.patients where id = $1`,
      [patientId],
    );
    return r[0] ?? null;
  }

  async setConsentForPhone(phone: string, state: "accepted" | "withdrawn"): Promise<void> {
    await this.db.query("update public.patients set consent_state = $2 where phone = $1", [phone, state]);
    if (state === "withdrawn") {
      await this.db.query(
        "update public.consent_records set withdrawn_at = now() where withdrawn_at is null and patient_id in (select id from public.patients where phone = $1)",
        [phone],
      );
    }
  }

  async caregivers(householdId: string): Promise<{ phone: string; language: Language }[]> {
    return this.db.query(
      "select phone, language from public.members where household_id = $1 and role in ('owner', 'co_caregiver') order by created_at",
      [householdId],
    );
  }

  // ---------------- capture ----------------

  async countActiveMedicines(householdId: string): Promise<number> {
    const r = await this.db.query<{ n: number }>(
      "select count(*)::int as n from public.medicines where household_id = $1 and status = 'active'",
      [householdId],
    );
    return r[0]?.n ?? 0;
  }

  async matchCatalogue(q: string, limit = 3) {
    if (!q.trim()) return [];
    return this.db.query<{ id: string; generic_name: string; brand: string | null; score: number }>(
      "select id, generic_name, brand, score from public.match_catalogue($1, $2)",
      [q, limit],
    );
  }

  async createCapture(a: {
    householdId: string;
    patientId: string;
    memberId: string;
    medicineId: string;
    stripId: string;
    referenceImageId: string;
    r2Key: string;
    mimeType: string;
    sha256: string;
    extraction: ExtractResponse;
    catalogue: { id: string; score: number } | null;
  }): Promise<void> {
    const f = a.extraction.fields;
    const displayName = f.brand_name ?? (f.salts.map((s) => s.name).join(" + ") || "Unknown medicine");
    await this.db.tx(async (tx) => {
      await tx.query(
        `insert into public.medicines (id, household_id, patient_id, catalogue_entry_id, display_name, salts, strength, form, status, created_by_member_id)
         values ($1, $2, $3, $4, $5, $6::text[], $7, $8, 'draft', $9)`,
        [a.medicineId, a.householdId, a.patientId, a.catalogue?.id ?? null, displayName, pgTextArray(f.salts.map((s) => s.name)), f.strength, f.dosage_form, a.memberId],
      );
      await tx.query(
        `insert into public.strips (id, household_id, medicine_id, batch, expiry_month, expiry_raw, manufacturer, source)
         values ($1, $2, $3, $4, $5::date, $6, $7, 'caregiver_photo')`,
        [a.stripId, a.householdId, a.medicineId, f.batch_number, f.expiry_month ? `${f.expiry_month}-01` : null, f.expiry_raw, f.manufacturer],
      );
      await tx.query(
        `insert into public.reference_images (id, household_id, strip_id, r2_key, mime_type, sha256, view_type)
         values ($1, $2, $3, $4, $5, $6, 'front')`,
        [a.referenceImageId, a.householdId, a.stripId, a.r2Key, a.mimeType, a.sha256],
      );
      await tx.query(
        `insert into public.extractions (household_id, strip_id, input_r2_keys, model, fields, needs_retake_reason, catalogue_entry_id, catalogue_score, latency_ms)
         values ($1, $2, $3::text[], $4, $5::jsonb, null, $6, $7, $8)`,
        [a.householdId, a.stripId, pgTextArray([a.r2Key]), a.extraction.model, JSON.stringify({ ...f, confidences: a.extraction.confidences }), a.catalogue?.id ?? null, a.catalogue?.score ?? null, a.extraction.latency_ms],
      );
    });
  }

  /** A failed read: keep the extraction for pipeline review, never the photo. */
  async recordRetake(householdId: string, x: ExtractResponse): Promise<void> {
    await this.db.query(
      `insert into public.extractions (household_id, input_r2_keys, model, fields, needs_retake_reason, latency_ms)
       values ($1, '{}'::text[], $2, $3::jsonb, $4, $5)`,
      [householdId, x.model, JSON.stringify({ ...x.fields, confidences: x.confidences }), x.needs_retake_reason, x.latency_ms],
    );
  }

  async medicineView(householdId: string, medicineId: string): Promise<MedicineView | null> {
    const r = await this.db.query<MedicineView>(
      `select m.id as medicine_id, m.household_id, m.patient_id, m.display_name, m.strength, m.salts, m.status,
              s.id as strip_id, s.batch, s.expiry_month::text as expiry_month, s.pieces_count
       from public.medicines m
       left join lateral (select * from public.strips where medicine_id = m.id order by created_at desc limit 1) s on true
       where m.household_id = $1 and m.id = $2`,
      [householdId, medicineId],
    );
    return r[0] ?? null;
  }

  async updateMedicineName(householdId: string, medicineId: string, name: string): Promise<void> {
    await this.db.query("update public.medicines set display_name = $3 where household_id = $1 and id = $2", [householdId, medicineId, name]);
  }

  async updateStrip(householdId: string, stripId: string, patch: { batch?: string; expiryMonth?: string; piecesCount?: number }): Promise<void> {
    if (patch.batch !== undefined)
      await this.db.query("update public.strips set batch = $3 where household_id = $1 and id = $2", [householdId, stripId, patch.batch]);
    if (patch.expiryMonth !== undefined)
      await this.db.query("update public.strips set expiry_month = $3::date where household_id = $1 and id = $2", [householdId, stripId, `${patch.expiryMonth}-01`]);
    if (patch.piecesCount !== undefined)
      await this.db.query("update public.strips set pieces_count = $3 where household_id = $1 and id = $2", [householdId, stripId, patch.piecesCount]);
  }

  async activateMedicine(householdId: string, medicineId: string, at: Date): Promise<void> {
    await this.db.query(
      "update public.medicines set status = 'active', confirmed_at = $3::timestamptz where household_id = $1 and id = $2",
      [householdId, medicineId, at.toISOString()],
    );
  }

  async activeMedicines(householdId: string): Promise<{ id: string; display_name: string; salts: string[] }[]> {
    return this.db.query("select id, display_name, salts from public.medicines where household_id = $1 and status = 'active'", [householdId]);
  }

  async referenceImage(id: string): Promise<{ id: string; r2_key: string; mime_type: string } | null> {
    const r = await this.db.query<{ id: string; r2_key: string; mime_type: string }>(
      "select id, r2_key, mime_type from public.reference_images where id = $1",
      [id],
    );
    return r[0] ?? null;
  }

  async setEmbedding(referenceImageId: string, embedding: number[]): Promise<void> {
    await this.db.query("update public.reference_images set embedding = $2::vector where id = $1", [referenceImageId, pgVector(embedding)]);
  }

  // ---------------- identification ----------------

  async countEmbeddedReferences(householdId: string): Promise<number> {
    const r = await this.db.query<{ n: number }>(
      `select count(*)::int as n from public.reference_images ri join public.strips s on s.id = ri.strip_id
       join public.medicines m on m.id = s.medicine_id
       where ri.household_id = $1 and ri.embedding is not null and m.status = 'active'`,
      [householdId],
    );
    return r[0]?.n ?? 0;
  }

  async matchReferenceImages(householdId: string, embedding: number[], k: number) {
    return this.db.query<{ reference_image_id: string; medicine_id: string; similarity: number }>(
      "select reference_image_id, medicine_id, similarity from public.match_reference_images($1, $2::vector, $3)",
      [householdId, pgVector(embedding), k],
    );
  }

  async referenceImagesForMedicine(householdId: string, medicineId: string, limit: number) {
    return this.db.query<{ r2_key: string; mime_type: string }>(
      `select ri.r2_key, ri.mime_type from public.reference_images ri join public.strips s on s.id = ri.strip_id
       where ri.household_id = $1 and s.medicine_id = $2 order by ri.created_at desc limit $3`,
      [householdId, medicineId, limit],
    );
  }

  async insertIdentification(a: {
    householdId: string;
    patientId: string | null;
    phone: string;
    queryKey: string;
    candidates: unknown;
    decision: string;
    chosenMedicineId: string | null;
    topScore: number | null;
    margin: number | null;
  }): Promise<void> {
    await this.db.query(
      `insert into public.identification_requests (household_id, patient_id, asked_by_phone, query_r2_key, candidates, decision, chosen_medicine_id, top_score, margin)
       values ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9)`,
      [a.householdId, a.patientId, a.phone, a.queryKey, JSON.stringify(a.candidates), a.decision, a.chosenMedicineId, a.topScore, a.margin],
    );
  }

  // ---------------- schedules & doses ----------------

  async createSchedule(a: {
    householdId: string;
    medicineId: string;
    slots: ScheduleSlot[];
    frequency: Frequency;
    startDate: string;
    endDate: string | null;
    authorMemberId: string | null;
  }): Promise<string> {
    return this.db.tx(async (tx) => {
      await tx.query("update public.schedules set active = false where household_id = $1 and medicine_id = $2", [a.householdId, a.medicineId]);
      const [r] = await tx.query<{ id: string }>(
        `insert into public.schedules (household_id, medicine_id, slots, frequency, start_date, end_date, author_member_id)
         values ($1, $2, $3::jsonb, $4::jsonb, $5::date, $6::date, $7) returning id`,
        [a.householdId, a.medicineId, JSON.stringify(a.slots), JSON.stringify(a.frequency), a.startDate, a.endDate, a.authorMemberId],
      );
      return r!.id;
    });
  }

  async activeSchedule(householdId: string, medicineId: string): Promise<{ slots: ScheduleSlot[] } | null> {
    const r = await this.db.query<{ slots: ScheduleSlot[] }>(
      "select slots from public.schedules where household_id = $1 and medicine_id = $2 and active order by created_at desc limit 1",
      [householdId, medicineId],
    );
    return r[0] ?? null;
  }

  async patientsWithActiveSchedules(): Promise<string[]> {
    const r = await this.db.query<{ patient_id: string }>(
      `select distinct m.patient_id from public.schedules s join public.medicines m on m.id = s.medicine_id
       where s.active and m.status = 'active'`,
    );
    return r.map((x) => x.patient_id);
  }

  async schedulesForPatient(patientId: string) {
    return this.db.query<{ id: string; medicine_id: string; household_id: string; slots: ScheduleSlot[]; frequency: Frequency; start_date: string; end_date: string | null }>(
      `select s.id, s.medicine_id, s.household_id, s.slots, s.frequency, s.start_date::text as start_date, s.end_date::text as end_date
       from public.schedules s join public.medicines m on m.id = s.medicine_id
       where m.patient_id = $1 and s.active and m.status = 'active'`,
      [patientId],
    );
  }

  /** Inserts missing dose events; returns all (new and existing) for the given keys. */
  async upsertDoseEvents(rows: { householdId: string; patientId: string; scheduleId: string; medicineId: string; slot: Slot; scheduledFor: Date }[]): Promise<number> {
    let created = 0;
    for (const r of rows) {
      const out = await this.db.query(
        `insert into public.dose_events (household_id, patient_id, schedule_id, medicine_id, slot, scheduled_for)
         values ($1, $2, $3, $4, $5, $6::timestamptz) on conflict (schedule_id, slot, scheduled_for) do nothing returning id`,
        [r.householdId, r.patientId, r.scheduleId, r.medicineId, r.slot, r.scheduledFor.toISOString()],
      );
      created += out.length;
    }
    return created;
  }

  private static DOSE_GROUP_SELECT = `
    select d.id as dose_event_id, d.patient_id, d.household_id, d.medicine_id, m.display_name, d.slot, d.scheduled_for, d.status,
           coalesce((select x->>'food' from jsonb_array_elements(s.slots) x where x->>'slot' = d.slot limit 1), 'any') as food,
           coalesce((select (x->>'quantity')::int from jsonb_array_elements(s.slots) x where x->>'slot' = d.slot limit 1), 1) as quantity
    from public.dose_events d
    join public.medicines m on m.id = d.medicine_id
    join public.schedules s on s.id = d.schedule_id`;

  async doseGroupAt(patientId: string, scheduledFor: Date): Promise<DoseGroupRow[]> {
    return this.db.query<DoseGroupRow>(
      `${Repo.DOSE_GROUP_SELECT} where d.patient_id = $1 and d.scheduled_for = $2::timestamptz and m.status = 'active' order by m.display_name`,
      [patientId, scheduledFor.toISOString()],
    );
  }

  async doseGroupOf(doseEventId: string): Promise<DoseGroupRow[]> {
    return this.db.query<DoseGroupRow>(
      `${Repo.DOSE_GROUP_SELECT}
       where (d.patient_id, d.scheduled_for) = (select patient_id, scheduled_for from public.dose_events where id = $1)
       order by m.display_name`,
      [doseEventId],
    );
  }

  /** Most recent reminded-but-open group for a patient (for a bare 👍 reply). */
  async latestOpenGroup(patientId: string, since: Date, until: Date): Promise<DoseGroupRow[]> {
    const r = await this.db.query<{ scheduled_for: Date }>(
      `select scheduled_for from public.dose_events where patient_id = $1 and status in ('pending', 'snoozed')
       and scheduled_for between $2::timestamptz and $3::timestamptz order by scheduled_for desc limit 1`,
      [patientId, since.toISOString(), until.toISOString()],
    );
    return r[0] ? this.doseGroupAt(patientId, new Date(r[0].scheduled_for)) : [];
  }

  async setDoseStatus(ids: string[], status: "taken" | "skipped" | "missed" | "snoozed", at: Date | null, channel: "whatsapp" | "dashboard" | null): Promise<void> {
    if (!ids.length) return;
    await this.db.query(
      `update public.dose_events set status = $2, confirmed_at = $3::timestamptz, channel = coalesce($4, channel)
       where id = any($1::uuid[]) and (status in ('pending', 'snoozed') or (status = 'missed' and $2 = 'taken'))`,
      [pgTextArray(ids), status, at?.toISOString() ?? null, channel],
    );
  }

  /** Closes yesterday: anything still pending or snoozed before `before` becomes missed. */
  async markMissedBefore(patientId: string, before: Date): Promise<number> {
    const r = await this.db.query(
      `update public.dose_events set status = 'missed' where patient_id = $1 and status in ('pending', 'snoozed')
       and scheduled_for < $2::timestamptz returning id`,
      [patientId, before.toISOString()],
    );
    return r.length;
  }

  async conversationStopped(phone: string): Promise<boolean> {
    const r = await this.db.query<{ state: string }>("select state from public.conversations where phone = $1", [phone]);
    return r[0]?.state === "stopped";
  }

  // ---------------- alerts ----------------

  async stripsForScan() {
    return this.db.query<{ strip_id: string; household_id: string; medicine_id: string; display_name: string; batch: string | null; expiry_month: string | null; pieces_count: number | null; strip_created_at: Date }>(
      `select s.id as strip_id, s.household_id, s.medicine_id, m.display_name, s.batch, s.expiry_month::text as expiry_month, s.pieces_count, s.created_at as strip_created_at
       from public.strips s join public.medicines m on m.id = s.medicine_id where m.status = 'active'`,
    );
  }

  async takenSince(medicineId: string, since: Date): Promise<number> {
    const r = await this.db.query<{ n: number }>(
      `${"select coalesce(sum(q.quantity), 0)::int as n from ("}${Repo.DOSE_GROUP_SELECT} where d.medicine_id = $1 and d.status = 'taken' and d.confirmed_at >= $2::timestamptz) q`,
      [medicineId, since.toISOString()],
    );
    return r[0]?.n ?? 0;
  }

  /** Returns the alert id if newly created (dedupe_key unique), else null. */
  async createAlert(a: { householdId: string; type: string; dedupeKey: string; medicineId?: string; stripId?: string; doseEventId?: string }): Promise<string | null> {
    const r = await this.db.query<{ id: string }>(
      `insert into public.alerts (household_id, type, medicine_id, strip_id, dose_event_id, dedupe_key)
       values ($1, $2, $3, $4, $5, $6) on conflict (dedupe_key) do nothing returning id`,
      [a.householdId, a.type, a.medicineId ?? null, a.stripId ?? null, a.doseEventId ?? null, a.dedupeKey],
    );
    return r[0]?.id ?? null;
  }

  async markAlertSent(id: string, at: Date): Promise<void> {
    await this.db.query("update public.alerts set state = 'sent', sent_at = $2::timestamptz where id = $1", [id, at.toISOString()]);
  }

  async patientsForDigest() {
    return this.db.query<{ id: string; household_id: string; name: string }>(
      "select p.id, p.household_id, p.name from public.patients p where exists (select 1 from public.dose_events d where d.patient_id = p.id)",
    );
  }

  async weeklyStats(patientId: string, from: Date, to: Date) {
    const r = await this.db.query<{ total: number; taken: number; missed: number }>(
      `select count(*)::int as total, count(*) filter (where status = 'taken')::int as taken,
              count(*) filter (where status in ('missed', 'skipped'))::int as missed
       from public.dose_events where patient_id = $1 and scheduled_for >= $2::timestamptz and scheduled_for < $3::timestamptz`,
      [patientId, from.toISOString(), to.toISOString()],
    );
    return r[0] ?? { total: 0, taken: 0, missed: 0 };
  }

  // ---------------- labels ----------------

  async createLabelJob(a: {
    householdId: string;
    patientId: string;
    medicineIds: string[];
    copies: Record<string, number>;
    language: Language;
    requestedByMemberId: string | null;
  }): Promise<{ id: string; status: LabelJobStatus }> {
    const r = await this.db.query<{ id: string; status: LabelJobStatus }>(
      `insert into public.label_jobs (household_id, patient_id, medicine_ids, copies, language, requested_by_member_id)
       values ($1, $2, $3::uuid[], $4::jsonb, $5, $6) returning id, status`,
      [a.householdId, a.patientId, a.medicineIds, JSON.stringify(a.copies), a.language, a.requestedByMemberId],
    );
    return r[0]!;
  }

  /** The job plus who asked (phone) and the patient's timezone. Null when the id is not in this household. */
  async labelJob(householdId: string, id: string) {
    const r = await this.db.query<{
      id: string;
      household_id: string;
      patient_id: string;
      medicine_ids: string[];
      copies: Record<string, number>;
      language: Language;
      status: LabelJobStatus;
      phone: string | null;
      timezone: string;
    }>(
      `select j.id, j.household_id, j.patient_id, j.medicine_ids, j.copies, j.language, j.status, mem.phone, p.timezone
       from public.label_jobs j
       join public.patients p on p.id = j.patient_id and p.household_id = j.household_id
       left join public.members mem on mem.id = j.requested_by_member_id and mem.household_id = j.household_id
       where j.household_id = $1 and j.id = $2`,
      [householdId, id],
    );
    return r[0] ?? null;
  }

  /** The patient's active medicines (all of them when `medicineIds` is empty) with latest strip expiry and active schedule. */
  async labelMedicines(householdId: string, patientId: string, medicineIds: string[]) {
    return this.db.query<{
      id: string;
      display_name: string;
      strength: string | null;
      purpose_label: Partial<Record<Language, string>> | null;
      expiry_month: string | null;
      slots: ScheduleSlot[] | null;
      frequency: Frequency | null;
    }>(
      `select m.id, m.display_name, m.strength, m.purpose_label, st.expiry_month::text as expiry_month, sc.slots, sc.frequency
       from public.medicines m
       left join lateral (select expiry_month from public.strips where household_id = m.household_id and medicine_id = m.id order by created_at desc limit 1) st on true
       left join lateral (select slots, frequency from public.schedules where household_id = m.household_id and medicine_id = m.id and active order by created_at desc limit 1) sc on true
       where m.household_id = $1 and m.patient_id = $2 and m.status = 'active'
         and (cardinality($3::uuid[]) = 0 or m.id = any($3::uuid[]))
       order by m.display_name`,
      [householdId, patientId, medicineIds],
    );
  }

  /** True when a row of this household was updated. */
  async setLabelJobStatus(householdId: string, id: string, status: LabelJobStatus, extra: { r2Key?: string; error?: string } = {}): Promise<boolean> {
    const r = await this.db.query<{ id: string }>(
      `update public.label_jobs set status = $3, r2_key = coalesce($4, r2_key), error = $5
       where household_id = $1 and id = $2 returning id`,
      [householdId, id, status, extra.r2Key ?? null, extra.error ?? null],
    );
    return r.length > 0;
  }

  // ---------------- qr tokens ----------------

  /** The medicine's live token, minting one if none. Throws when the medicine is not in this household. */
  async mintQrToken(householdId: string, medicineId: string): Promise<string> {
    const live = `select token from public.qr_tokens where household_id = $1 and medicine_id = $2 and revoked_at is null`;
    const existing = await this.db.query<{ token: string }>(live, [householdId, medicineId]);
    if (existing[0]) return existing[0].token;
    await this.db.query(
      `insert into public.qr_tokens (household_id, medicine_id, token)
       select $1, m.id, $3 from public.medicines m where m.household_id = $1 and m.id = $2
       on conflict do nothing`,
      [householdId, medicineId, randomBytes(16).toString("base64url")],
    );
    const t = (await this.db.query<{ token: string }>(live, [householdId, medicineId]))[0]?.token;
    if (!t) throw new Error("medicine not in household");
    return t;
  }

  /** Public lookup by token only. Returns display fields, never ids; null for unknown, revoked or stopped. */
  async resolveQrToken(token: string): Promise<{ displayName: string; strength: string | null } | null> {
    const r = await this.db.query<{ display_name: string; strength: string | null }>(
      `select m.display_name, m.strength
       from public.qr_tokens q
       join public.medicines m on m.id = q.medicine_id and m.household_id = q.household_id
       where q.token = $1 and q.revoked_at is null and m.status <> 'stopped'`,
      [token],
    );
    return r[0] ? { displayName: r[0].display_name, strength: r[0].strength } : null;
  }

  /** Public page data by token only: display fields, latest strip expiry, active schedule row and the patient's language. No ids, phone or patient name. */
  async qrPage(token: string) {
    const r = await this.db.query<{
      display_name: string;
      strength: string | null;
      purpose_label: Partial<Record<Language, string>> | null;
      expiry_month: string | null;
      slots: ScheduleSlot[] | null;
      frequency: Frequency | null;
      language: Language | null;
      timezone: string | null;
    }>(
      `select m.display_name, m.strength, m.purpose_label, st.expiry_month::text as expiry_month, sc.slots, sc.frequency, p.language, p.timezone
       from public.qr_tokens q
       join public.medicines m on m.id = q.medicine_id and m.household_id = q.household_id
       left join public.patients p on p.id = m.patient_id and p.household_id = m.household_id
       left join lateral (select expiry_month from public.strips where household_id = m.household_id and medicine_id = m.id order by created_at desc limit 1) st on true
       left join lateral (select slots, frequency from public.schedules where household_id = m.household_id and medicine_id = m.id and active order by created_at desc limit 1) sc on true
       where q.token = $1 and q.revoked_at is null and m.status <> 'stopped'`,
      [token],
    );
    return r[0] ?? null;
  }

  /** Revokes the medicine's live tokens; returns how many. */
  async revokeQrTokens(householdId: string, medicineId: string): Promise<number> {
    const r = await this.db.query<{ id: string }>(
      `update public.qr_tokens set revoked_at = now()
       where household_id = $1 and medicine_id = $2 and revoked_at is null returning id`,
      [householdId, medicineId],
    );
    return r.length;
  }
}
