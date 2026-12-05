import { randomUUID } from "node:crypto";
import {
  ACTION,
  canAddMedicine,
  duplicateSalts,
  expiryAlertFor,
  FOOD,
  foodLabel,
  formatExpiry,
  HELP_KEYWORDS,
  IDENTIFY_KEYWORDS,
  isLanguage,
  LABEL_KEYWORDS,
  joinList,
  label,
  localDate,
  parseAction,
  SLOTS,
  slotLabel,
  START_KEYWORDS,
  STOP_KEYWORDS,
  t,
  type Food,
  type Language,
  type MessageKey,
  type RetakeReason,
  type ScheduleSlot,
  type Slot,
} from "@pp/shared";
import { mediaKey } from "../adapters/storage.js";
import { IDENTIFIER, maskPhone, send, type Deps } from "../context.js";
import { expandPatientDay } from "../jobs/doses.js";
import { JOBS, type OutMsg } from "../ports.js";
import type { ConversationRow, MedicineView } from "../repo.js";
import type { Inbound } from "../whatsapp/webhook.js";
import { parseFix } from "./fix.js";

/**
 * Conversation states (conversations.state). Diagram: docs/diagrams/conversation-state-machine.md.
 * Button/list replies carry their own target ids (ACTION), so they work from any state.
 */
export const STATES = [
  "new",
  "awaiting_language",
  "awaiting_consent",
  "idle",
  "awaiting_confirm",
  "awaiting_fix",
  "awaiting_slots",
  "awaiting_food",
  "awaiting_identify_photo",
  "stopped",
] as const;
export type State = (typeof STATES)[number];

export const CONSENT_VERSION = "2026-11-28.v1";

interface Ctx {
  d: Deps;
  m: Inbound;
  conv: ConversationRow;
  lang: Language;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[?!.।]+$/u, "");
const matches = (text: string, keys: readonly string[]) => keys.some((k) => norm(text) === k || norm(text).startsWith(k + " "));
const THUMBS = /^(👍|👍🏻|👍🏼|👍🏽|👍🏾|👍🏿|✅|ok|done|taken|ले ली|ले लिया|খেয়েছি)$/iu;

/** Entry point: one inbound WhatsApp message. Idempotent on wa_message_id. */
export async function handleInbound(d: Deps, m: Inbound): Promise<void> {
  if (!(await d.repo.recordInbound(m.id, m.from, m.kind))) return; // Meta retry
  await d.repo.touchInbound(m.from, m.at);
  const conv = (await d.repo.getConversation(m.from)) ?? {
    phone: m.from,
    household_id: null,
    member_id: null,
    state: "new",
    context: {},
    language: null,
    last_inbound_at: m.at,
  };
  const c: Ctx = { d, m, conv, lang: conv.language ?? "en" };
  try {
    await route(c);
  } catch (e) {
    d.log.error("inbound failed", { from: maskPhone(m.from), kind: m.kind, error: e instanceof Error ? e.message : String(e) });
    await reply(c, { kind: "text", body: t(c.lang, "error_generic") });
  }
}

async function save(c: Ctx, state: State, context: Record<string, unknown> = {}) {
  c.conv = { ...c.conv, state, context, language: c.lang };
  await c.d.repo.saveConversation(c.conv);
}

const reply = (c: Ctx, msg: OutMsg) => send(c.d, c.m.from, msg, c.conv.household_id);
const say = (c: Ctx, key: MessageKey, params: Record<string, string | number> = {}) => reply(c, { kind: "text", body: t(c.lang, key, params) });

async function route(c: Ctx): Promise<void> {
  const { m } = c;
  const text = m.kind === "text" ? m.text : m.kind === "image" ? (m.caption ?? "") : "";

  // Global words work in any state.
  if (m.kind === "text" && matches(text, STOP_KEYWORDS)) {
    await save(c, "stopped", { resume: c.conv.household_id ? "idle" : "new" });
    return void (await say(c, "stopped"));
  }
  if (c.conv.state === "stopped") {
    if (m.kind === "text" && matches(text, START_KEYWORDS)) {
      await save(c, (c.conv.context.resume as State | undefined) ?? "idle");
      return void (await say(c, "restarted"));
    }
    return; // stay silent while stopped
  }

  // Onboarding: language -> consent -> household.
  if (!c.conv.household_id) return onboarding(c);

  if (m.kind === "action") return action(c, m.actionId);
  if (m.kind === "unsupported") return void (await say(c, "unsupported"));

  if (m.kind === "image") {
    if (c.conv.state === "awaiting_identify_photo" || (text && matches(text, IDENTIFY_KEYWORDS))) return identify(c, m.mediaId);
    return capture(c, m.mediaId);
  }

  // Text in a signed-up conversation.
  if (matches(text, HELP_KEYWORDS)) return void (await say(c, "help_menu"));
  if (matches(text, IDENTIFY_KEYWORDS)) {
    await save(c, "awaiting_identify_photo");
    return void (await say(c, "identify_prompt"));
  }
  if (matches(text, LABEL_KEYWORDS)) {
    const patient = await c.d.repo.patientForPhone(c.conv.household_id, m.from);
    return patient ? requestLabels(c, patient.id) : void (await say(c, "labels_none"));
  }
  if (c.conv.state === "awaiting_fix" || c.conv.state === "awaiting_confirm") {
    const medicineId = c.conv.context.medicineId as string | undefined;
    if (medicineId) return applyFix(c, medicineId, text);
  }
  if (THUMBS.test(text.trim())) return thumbsUp(c);
  await say(c, "unsupported");
}

// ---------------------------------------------------------------- onboarding

async function onboarding(c: Ctx) {
  const { m } = c;
  if (m.kind === "action") {
    const a = parseAction(m.actionId);
    if (a.kind === "lang" && isLanguage(a.args[0])) {
      c.lang = a.args[0];
      await save(c, "awaiting_consent");
      return void (await consentPrompt(c));
    }
    if (a.kind === "consent" && a.args[0] === "yes" && c.conv.language) {
      const ids = await c.d.repo.createHousehold({ phone: m.from, displayName: m.name, language: c.lang, consentVersion: CONSENT_VERSION });
      c.conv = { ...c.conv, household_id: ids.householdId, member_id: ids.memberId };
      await save(c, "idle");
      return void (await say(c, "welcome"));
    }
    if (a.kind === "consent" && a.args[0] === "no") {
      await save(c, "new");
      return void (await say(c, "consent_declined"));
    }
  }
  if (c.conv.state === "awaiting_consent" && c.conv.language) return void (await consentPrompt(c));
  await save(c, "awaiting_language");
  await reply(c, {
    kind: "buttons",
    body: t(c.lang, "lang_prompt"),
    buttons: (["en", "hi", "bn"] as const).map((l) => ({ id: ACTION.lang(l), title: label(l, `lang_${l}`) })),
  });
}

const consentPrompt = (c: Ctx) =>
  reply(c, {
    kind: "buttons",
    body: t(c.lang, "consent"),
    buttons: [
      { id: ACTION.consent("yes"), title: label(c.lang, "btn_agree") },
      { id: ACTION.consent("no"), title: label(c.lang, "btn_decline") },
    ],
  });

// ---------------------------------------------------------------- capture (strip photo -> draft medicine)

const RETAKE_KEY: Record<RetakeReason, MessageKey> = {
  blurry: "retake_blurry",
  glare: "retake_glare",
  cropped: "retake_cropped",
  not_medicine: "retake_not_medicine",
  cut_piece_missing_details: "retake_cut_piece",
  unreadable: "retake_unreadable",
};

async function capture(c: Ctx, mediaId: string) {
  const { d } = c;
  const hh = c.conv.household_id!;
  const plan = await d.repo.householdPlan(hh);
  if (!canAddMedicine(plan, await d.repo.countActiveMedicines(hh))) return void (await say(c, "limit_reached"));

  await say(c, "reading");
  const media = await d.wa.fetchMedia(mediaId);
  const image = { bytes: media.bytes, mimeType: media.mimeType, viewHint: "front" as const };
  const x = await d.ml.extract([image]);

  if (x.needs_retake_reason) {
    await d.repo.recordRetake(hh, x); // photo itself is NOT kept for failed reads
    return void (await say(c, RETAKE_KEY[x.needs_retake_reason] ?? "retake_unreadable"));
  }

  const q = x.fields.brand_name ?? x.fields.salts.map((s) => s.name).join(" ");
  const best = (await d.repo.matchCatalogue(q, 1))[0];
  const catalogue = best && best.score >= d.config.CATALOGUE_MIN_SCORE ? { id: best.id, score: best.score } : null;

  const patient = await d.repo.patientForPhone(hh, c.m.from);
  if (!patient) throw new Error("household has no patient");
  const ids = { medicineId: randomUUID(), stripId: randomUUID(), referenceImageId: randomUUID() };
  const r2Key = mediaKey(hh, "strips", ids.referenceImageId, media.mimeType);
  await d.store.put(r2Key, media.bytes, media.mimeType);
  await d.repo.createCapture({
    householdId: hh,
    patientId: patient.id,
    memberId: c.conv.member_id!,
    ...ids,
    r2Key,
    mimeType: media.mimeType,
    sha256: media.sha256,
    extraction: x,
    catalogue,
  });
  await d.queue.send(JOBS.embed, { referenceImageId: ids.referenceImageId }, { singletonKey: `embed:${ids.referenceImageId}` });

  await save(c, "awaiting_confirm", { medicineId: ids.medicineId });
  const view = (await d.repo.medicineView(hh, ids.medicineId))!;
  await confirmPrompt(c, view);
}

async function confirmPrompt(c: Ctx, v: MedicineView) {
  const expiry = v.expiry_month?.slice(0, 7) ?? null;
  await reply(c, {
    kind: "buttons",
    body: t(c.lang, "confirm_summary", { name: medName(v), batch: v.batch ?? "?", expiry: formatExpiry(c.lang, expiry) }),
    buttons: [
      { id: ACTION.confirm(v.medicine_id), title: label(c.lang, "btn_confirm") },
      { id: ACTION.fix(v.medicine_id), title: label(c.lang, "btn_fix") },
    ],
  });
  if (expiry && expiryAlertFor(`${expiry}-01`, localDate(c.d.clock.now(), "Asia/Kolkata")) === "expired") {
    await say(c, "expired", { name: medName(v), batch: v.batch ?? "?", expiry: formatExpiry(c.lang, expiry) });
  }
}

/** "Telma 40" stays; a name with no number gets its strength appended ("Ecosprin" -> "Ecosprin 75 mg"). */
const medName = (v: { display_name: string; strength: string | null }) =>
  v.strength && !/\d/.test(v.display_name) ? `${v.display_name} ${v.strength}` : v.display_name;

async function applyFix(c: Ctx, medicineId: string, text: string) {
  const hh = c.conv.household_id!;
  const fix = parseFix(text);
  const v = await c.d.repo.medicineView(hh, medicineId);
  if (!fix || !v) return void (await say(c, "fix_unknown"));
  if (fix.field === "name") await c.d.repo.updateMedicineName(hh, medicineId, fix.value);
  else if (v.strip_id) {
    if (fix.field === "expiry") await c.d.repo.updateStrip(hh, v.strip_id, { expiryMonth: fix.value });
    if (fix.field === "batch") await c.d.repo.updateStrip(hh, v.strip_id, { batch: fix.value.toUpperCase() });
    if (fix.field === "pieces") await c.d.repo.updateStrip(hh, v.strip_id, { piecesCount: fix.value });
  }
  await say(c, "fix_saved");
  if (v.status === "draft") {
    await save(c, "awaiting_confirm", { medicineId });
    await confirmPrompt(c, (await c.d.repo.medicineView(hh, medicineId))!);
  } else await save(c, "idle");
}

// ---------------------------------------------------------------- buttons / list replies

async function action(c: Ctx, id: string) {
  const { d } = c;
  const hh = c.conv.household_id!;
  const a = parseAction(id);
  switch (a.kind) {
    case "lang": {
      if (isLanguage(a.args[0])) c.lang = a.args[0];
      await save(c, "idle");
      return void (await say(c, "fix_saved"));
    }
    case "consent":
      return void (await say(c, "welcome"));
    case "confirm": {
      const v = await d.repo.medicineView(hh, a.args[0]!);
      if (!v) return void (await say(c, "error_generic"));
      if (v.status === "draft") await d.repo.activateMedicine(hh, v.medicine_id, d.clock.now());
      const dup = duplicateSalts(await d.repo.activeMedicines(hh));
      for (const [salt, ids] of dup) {
        if (!ids.includes(v.medicine_id)) continue;
        const others = (await d.repo.activeMedicines(hh)).filter((x) => ids.includes(x.id) && x.id !== v.medicine_id).map((x) => x.display_name);
        await say(c, "duplicate_salt_warning", { name: v.display_name, salt, other: joinList(c.lang, others) });
      }
      await save(c, "awaiting_slots", { medicineId: v.medicine_id });
      return void (await slotsPrompt(c, v));
    }
    case "fix": {
      await save(c, "awaiting_fix", { medicineId: a.args[0] });
      return void (await say(c, "fix_prompt"));
    }
    case "slots": {
      const [medicineId, csv] = a.args as [string, string];
      const v = await d.repo.medicineView(hh, medicineId);
      if (!v) return void (await say(c, "error_generic"));
      if (csv === "none") {
        await save(c, "idle");
        return void (await say(c, "schedule_skipped", { name: v.display_name }));
      }
      await save(c, "awaiting_food", { medicineId, slots: csv });
      return void (await reply(c, {
        kind: "buttons",
        body: t(c.lang, "ask_food"),
        buttons: FOOD.map((f) => ({ id: ACTION.food(medicineId, csv, f), title: foodLabel(c.lang, f) })),
      }));
    }
    case "food": {
      const [medicineId, csv, food] = a.args as [string, string, Food];
      const slots = csv.split(",").filter((s): s is Slot => (SLOTS as readonly string[]).includes(s));
      if (!slots.length || !(FOOD as readonly string[]).includes(food)) return void (await say(c, "error_generic"));
      const v = await d.repo.medicineView(hh, medicineId);
      const patient = v && (await d.repo.patient(v.patient_id));
      if (!v || !patient) return void (await say(c, "error_generic"));
      // Instruction provenance: these slots/food come from the caregiver's own taps. Nothing here is model-authored.
      const scheduleSlots: ScheduleSlot[] = slots.map((slot) => ({ slot, food, quantity: 1 }));
      await d.repo.createSchedule({
        householdId: hh,
        medicineId,
        slots: scheduleSlots,
        frequency: { kind: "daily" },
        startDate: localDate(d.clock.now(), patient.timezone),
        endDate: null,
        authorMemberId: c.conv.member_id,
      });
      await expandPatientDay(d, patient.id);
      await save(c, "idle");
      return void (await reply(c, {
        kind: "buttons",
        body: t(c.lang, "schedule_saved", {
          patient: patient.name,
          slots: joinList(c.lang, slots.map((s) => slotLabel(c.lang, s))),
          food: foodLabel(c.lang, food),
        }),
        buttons: [{ id: ACTION.labels(patient.id), title: label(c.lang, "btn_labels") }],
      }));
    }
    case "labels":
      return requestLabels(c, a.args[0]!);
    case "dose": {
      const [act, doseEventId] = a.args as ["taken" | "later" | "skip", string];
      const group = (await d.repo.doseGroupOf(doseEventId)).filter((g) => g.household_id === hh);
      const open = group.filter((g) => g.status === "pending" || g.status === "snoozed" || (act === "taken" && g.status === "missed"));
      const ids = open.map((g) => g.dose_event_id);
      if (act === "taken") {
        await d.repo.setDoseStatus(ids, "taken", d.clock.now(), "whatsapp");
        return void (await say(c, "dose_taken_ack"));
      }
      if (act === "skip") {
        await d.repo.setDoseStatus(ids, "skipped", null, "whatsapp");
        return void (await say(c, "dose_skipped_ack"));
      }
      await d.repo.setDoseStatus(ids, "snoozed", null, "whatsapp");
      const first = group[0];
      if (first) {
        const at = new Date(d.clock.now().getTime() + d.config.SNOOZE_MIN * 60000);
        await d.queue.send(JOBS.reminder, { patientId: first.patient_id, scheduledFor: new Date(first.scheduled_for).toISOString(), snooze: true }, { startAfter: at });
      }
      return void (await say(c, "dose_snoozed_ack"));
    }
    default:
      return void (await say(c, "unsupported"));
  }
}

const DEFAULT_LABEL_COPIES = 10;

/** Queue a label.render job for the patient's active medicines; copies = strip pieces_count, else 10. */
async function requestLabels(c: Ctx, patientId: string) {
  const { d } = c;
  const hh = c.conv.household_id!;
  const views = [];
  for (const { id } of await d.repo.activeMedicines(hh)) {
    const v = await d.repo.medicineView(hh, id);
    if (v && v.patient_id === patientId) views.push(v);
  }
  if (!views.length) return void (await say(c, "labels_none"));
  const job = await d.repo.createLabelJob({
    householdId: hh,
    patientId,
    medicineIds: views.map((v) => v.medicine_id),
    copies: Object.fromEntries(views.map((v) => [v.medicine_id, v.pieces_count ?? DEFAULT_LABEL_COPIES])),
    language: c.lang,
    requestedByMemberId: c.conv.member_id,
  });
  await d.queue.send(JOBS.labelRender, { householdId: hh, jobId: job.id }, { singletonKey: `label:${job.id}` });
  await say(c, "labels_queued");
}

const slotsPrompt =(c: Ctx, v: MedicineView) => {
  const row = (csv: string, title: string) => ({ id: ACTION.slots(v.medicine_id, csv), title });
  return reply(c, {
    kind: "list",
    body: t(c.lang, "ask_slots", { name: v.display_name }),
    button: label(c.lang, "list_button"),
    rows: [
      row("morning", slotLabel(c.lang, "morning")),
      row("afternoon", slotLabel(c.lang, "afternoon")),
      row("night", slotLabel(c.lang, "night")),
      row("morning,night", label(c.lang, "slots_mn")),
      row("morning,afternoon,night", label(c.lang, "slots_man")),
      row("none", label(c.lang, "slots_none")),
    ],
  });
};

/** A bare 👍 / "taken": confirm the most recent open dose group from the last 6 hours. */
async function thumbsUp(c: Ctx) {
  const hh = c.conv.household_id!;
  const p = await c.d.repo.patientForPhone(hh, c.m.from);
  if (!p) return void (await say(c, "unsupported"));
  const now = c.d.clock.now();
  const group = await c.d.repo.latestOpenGroup(p.id, new Date(now.getTime() - 6 * 3600 * 1000), new Date(now.getTime() + 15 * 60000));
  if (!group.length) return void (await say(c, "unsupported"));
  await c.d.repo.setDoseStatus(group.filter((g) => g.status === "pending" || g.status === "snoozed").map((g) => g.dose_event_id), "taken", now, "whatsapp");
  await say(c, "dose_taken_ack");
}

// ---------------------------------------------------------------- identification (loose piece -> which of MY medicines?)

/**
 * Closed set: only this household's active medicines are candidates. pgvector kNN (cosine) over
 * reference_images, aggregate max similarity per medicine, send top rerank_top_n with up to 2
 * reference photos each to services/ml /v1/identify, which applies the thresholds in
 * packages/shared/config/identifier.json. Never guesses: answer | ask_chemist | not_in_cabinet.
 */
async function identify(c: Ctx, mediaId: string) {
  const { d } = c;
  const hh = c.conv.household_id!;
  await save(c, "idle");
  if ((await d.repo.countEmbeddedReferences(hh)) === 0) return void (await say(c, "identify_empty_cabinet"));

  const media = await d.wa.fetchMedia(mediaId);
  const queryKey = mediaKey(hh, "queries", randomUUID(), media.mimeType);
  await d.store.put(queryKey, media.bytes, media.mimeType);
  const query = { bytes: media.bytes, mimeType: media.mimeType, viewHint: "loose_tablet" as const };
  const { embedding } = await d.ml.embed(query);

  const knn = await d.repo.matchReferenceImages(hh, embedding, IDENTIFIER.knn_k);
  const best = new Map<string, number>();
  for (const r of knn) best.set(r.medicine_id, Math.max(best.get(r.medicine_id) ?? -1, Number(r.similarity)));
  const ranked = [...best].sort((a, b) => b[1] - a[1]);

  const candidates = [];
  for (const [i, [medicineId, knnScore]] of ranked.entries()) {
    const refs = i < IDENTIFIER.rerank_top_n ? await d.repo.referenceImagesForMedicine(hh, medicineId, 2) : [];
    const referenceImages = [];
    for (const r of refs) referenceImages.push({ bytes: await d.store.get(r.r2_key), mimeType: r.mime_type, viewHint: "front" as const });
    candidates.push({ medicineId, knnScore: Math.max(-1, Math.min(1, knnScore)), referenceImages });
  }
  const res = await d.ml.identify(query, candidates);
  const patient = await d.repo.patientForPhone(hh, c.m.from);
  await d.repo.insertIdentification({
    householdId: hh,
    patientId: patient?.id ?? null,
    phone: c.m.from,
    queryKey,
    candidates: res.candidates,
    decision: res.decision,
    chosenMedicineId: res.medicine_id,
    topScore: res.top_score,
    margin: res.margin,
  });

  if (res.decision === "not_in_cabinet") return void (await say(c, "identify_not_in_cabinet"));
  if (res.decision === "ask_chemist" || !res.medicine_id) return void (await say(c, "identify_ask_chemist"));
  const v = await d.repo.medicineView(hh, res.medicine_id);
  if (!v) return void (await say(c, "identify_ask_chemist"));
  const expiry = v.expiry_month?.slice(0, 7) ?? null;
  if (expiry && expiryAlertFor(`${expiry}-01`, localDate(d.clock.now(), "Asia/Kolkata")) === "expired")
    return void (await say(c, "identify_answer_expired", { name: medName(v), expiry: formatExpiry(c.lang, expiry) }));
  const sched = await d.repo.activeSchedule(hh, v.medicine_id);
  const schedule = sched?.slots.length
    ? t(c.lang, "schedule_line", {
        slots: joinList(c.lang, sched.slots.map((s) => slotLabel(c.lang, s.slot))),
        food: foodLabel(c.lang, sched.slots[0]!.food),
      })
    : t(c.lang, "schedule_none");
  await say(c, "identify_answer", { name: medName(v), schedule });
}
