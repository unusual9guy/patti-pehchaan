# Data flows

One sequence per path. Participant names match the code: `api` is `apps/api/src/app.ts`, `engine` is `apps/api/src/conversation/engine.ts`, `jobs` is `apps/api/src/jobs/`, `ml` is `services/ml/pp_ml/app.py`, `db` is Supabase Postgres (tables in [er-diagram.md](er-diagram.md)).

## 1. Strip photo intake (Milestone 0)

```mermaid
sequenceDiagram
  autonumber
  actor CG as Caregiver
  participant WA as WhatsApp Cloud API
  participant API as api POST /webhooks/whatsapp
  participant Q as pg-boss
  participant EN as engine handleInbound
  participant DB as Postgres
  participant R2 as R2 bucket
  participant ML as ml service
  participant GM as Gemini

  CG->>WA: photo of a full strip, type image
  WA->>API: POST body object whatsapp_business_account<br/>entry.changes.value.messages[].image.id, mime_type, caption<br/>header X-Hub-Signature-256
  alt signature wrong or missing while WA_APP_SECRET set
    API-->>WA: 401 bad signature
  else body is not a WABA webhook
    API-->>WA: 400 bad payload
  else ok
    API->>Q: send wa.inbound Inbound kind image, singletonKey in:wamid
    API-->>WA: 200 ok
  end
  Q->>EN: wa.inbound
  EN->>DB: insert inbound_messages wa_message_id on conflict do nothing
  alt duplicate delivery
    EN-->>Q: done, nothing sent
  end
  EN->>DB: upsert conversations.last_inbound_at
  EN->>DB: households.plan, count medicines status active
  alt free plan and 3 active medicines
    EN->>WA: text limit_reached, prices 149 and 1199 INR
  end
  EN->>WA: text reading
  EN->>WA: GET /v23.0/media-id, then GET url, Bearer token
  WA-->>EN: bytes, mime_type, sha256 computed locally
  EN->>ML: POST /v1/extract images[1] b64, mime_type, view_hint front<br/>Bearer ML_SHARED_SECRET, timeout 45 s
  ML->>GM: generate_content, response_schema RawExtraction, temperature 0, timeout 30 s
  GM-->>ML: is_medicine, brand_name, salts[], strength, dosage_form,<br/>batch_number, expiry_text, mfg_text, manufacturer, mrp_inr,<br/>is_cut_piece, h2_qr_present, blurry, glare, cropped, confidences
  ML->>ML: finalize: parse_month expiry to YYYY-MM, reject full dates,<br/>field confidence below 0.6 counts as unread, pick retake reason
  ML-->>EN: ExtractResponse fields, confidences, image_quality,<br/>needs_retake_reason, model, latency_ms
  alt ML error or timeout
    ML-->>EN: 502 extractor_failed
    EN->>WA: text error_generic
  else needs_retake_reason set: blurry, glare, cropped, not_medicine, cut_piece_missing_details, unreadable
    EN->>DB: insert extractions with needs_retake_reason, input_r2_keys empty
    EN->>WA: text retake_reason, photo NOT stored
  else readable
    EN->>DB: match_catalogue brand or salts, keep if score at least 0.45
    EN->>R2: PutObject households/HID/strips/reference_image_id.jpg
    EN->>DB: one transaction: medicines status draft, strips source caregiver_photo,<br/>reference_images view_type front embedding null, extractions
    EN->>Q: send image.embed referenceImageId
    EN->>DB: conversations.state awaiting_confirm, context medicineId
    EN->>WA: buttons confirm_summary name, batch, expiry<br/>ids confirm:MID and fix:MID
    opt strip already expired
      EN->>WA: text expired
    end
  end
  Q->>ML: image.embed: GetObject from R2, POST /v1/embed
  ML-->>Q: model, dim 1408, embedding
  Q->>DB: update reference_images.embedding
  CG->>WA: taps Yes, correct
  WA->>API: interactive button_reply id confirm:MID
  API->>Q: wa.inbound
  Q->>EN: action confirm
  EN->>DB: medicines status active, confirmed_at
  opt another active medicine shares a salt
    EN->>WA: text duplicate_salt_warning
  end
  EN->>WA: list ask_slots, rows slots:MID:morning, afternoon, night,<br/>morning,night, morning,afternoon,night, none
  CG->>WA: picks a row, then taps food before, after or any
  EN->>DB: schedules slots[slot, food, quantity 1], frequency daily, start_date today IST,<br/>author_member_id, older schedules for the medicine set active false
  EN->>DB: dose_events for today's slots still in the future
  EN->>Q: reminder.send at each slot time, dose.escalate 60 min later
  EN->>WA: text schedule_saved
```

The schedule is only ever what the caregiver tapped. No model output reaches `schedules` (instruction provenance).

## 2. Identification of a loose piece, with thresholds

```mermaid
sequenceDiagram
  autonumber
  actor U as Caregiver or patient
  participant WA as WhatsApp Cloud API
  participant EN as engine identify
  participant DB as Postgres
  participant R2 as R2 bucket
  participant ML as ml service

  U->>WA: text what is this, or a photo captioned with it
  EN->>DB: conversations.state awaiting_identify_photo
  EN->>WA: text identify_prompt
  U->>WA: photo of the piece
  EN->>DB: count reference_images with embedding, medicine active, this household
  alt none
    EN->>WA: text identify_empty_cabinet, ask your chemist
  else at least one
    EN->>R2: PutObject households/HID/queries/UUID.jpg
    EN->>ML: POST /v1/embed image view_hint loose_tablet
    ML-->>EN: embedding 1408
    EN->>DB: match_reference_images p_household_id, p_embedding, p_k knn_k 20
    DB-->>EN: reference_image_id, strip_id, medicine_id, similarity = 1 - cosine distance
    EN->>EN: keep max similarity per medicine, sort desc
    EN->>R2: GetObject up to 2 reference photos for each of the top rerank_top_n 3
    EN->>ML: POST /v1/identify query_image, candidates[] medicine_id, knn_score, reference_images
    ML->>ML: rerank top 3 with Gemini same_probability when RERANKER gemini<br/>non-reranked candidates capped at t_answer - 0.01
    ML->>ML: decide on scores, thresholds from packages/shared/config/identifier.json
    ML-->>EN: decision, medicine_id, top_score, margin, candidates[], thresholds
    EN->>DB: insert identification_requests with all candidates and scores
    alt decision answer
      alt that strip expired
        EN->>WA: text identify_answer_expired, do not take it
      else
        EN->>WA: text identify_answer name plus the caregiver's own schedule_line
      end
    else decision ask_chemist
      EN->>WA: text identify_ask_chemist
    else decision not_in_cabinet
      EN->>WA: text identify_not_in_cabinet
    end
    EN->>DB: conversations.state idle
  end
```

```mermaid
flowchart TD
  S["scores sorted desc<br/>top = s1, margin = s1 - s2, s2 = 0 if only one"] --> E{"no candidates?"}
  E -->|"yes"| N["not_in_cabinet"]
  E -->|"no"| T{"top below t_none 0.5?"}
  T -->|"yes"| N
  T -->|"no"| A{"top at least t_answer 0.85<br/>AND margin at least 0.15?"}
  A -->|"yes"| Y["answer: medicine_id of top"]
  A -->|"no"| C["ask_chemist"]
```

Thresholds live in one file, `packages/shared/config/identifier.json` (`t_answer 0.85`, `margin 0.15`, `t_none 0.5`, `knn_k 20`, `rerank_top_n 3`). They must be recalibrated on a home evaluation set before launch. The set is closed: only this household's active medicines can ever be an answer.

## 3. Reminders and escalation

```mermaid
sequenceDiagram
  autonumber
  participant CR as cron dose.expand_day 00:05 IST
  participant J as jobs
  participant DB as Postgres
  participant Q as pg-boss
  participant WA as WhatsApp Cloud API
  actor P as Patient
  actor CG as Other caregivers

  CR->>J: dose.expand_day
  loop each patient with an active schedule on an active medicine
    J->>DB: dose_events status pending or snoozed before local midnight become missed
    J->>J: expandForDate schedule, today, patients.slot_times, patients.timezone<br/>daily, weekly weekdays, or alternate, stop after end_date
    J->>DB: insert dose_events on conflict schedule_id, slot, scheduled_for do nothing
    J->>Q: reminder.send startAfter scheduled_for, singletonKey rem:patient:time
    J->>Q: dose.escalate startAfter scheduled_for + ESCALATE_AFTER_MIN 60
  end
  Q->>J: reminder.send patientId, scheduledFor
  J->>DB: patient phone, consent_state, conversations.state, open dose group
  alt no phone, consent not accepted, STOP sent, or all confirmed
    J-->>Q: done, nothing sent
  else inside quiet_hours 22:30 to 07:00 local
    J->>Q: reminder.send again at quiet_hours.end
  else patient wrote within 24 h
    J->>WA: buttons reminder slot, patient, list<br/>dose:taken:DID, dose:later:DID, dose:skip:DID
  else outside the 24 h window
    J->>WA: template dose_reminder params slot, patient, list joined with semicolons<br/>quick replies carry the same dose ids
  end
  WA->>P: reminder
  alt Taken, or a bare thumbs up within 6 h
    P->>WA: button dose:taken:DID
    J->>DB: whole group status taken, confirmed_at, channel whatsapp
  else Later
    P->>WA: button dose:later:DID
    J->>DB: status snoozed
    J->>Q: reminder.send in SNOOZE_MIN 30
  else Skip
    P->>WA: button dose:skip:DID
    J->>DB: status skipped
  end
  Q->>J: dose.escalate 60 min after the slot
  J->>DB: group still pending or snoozed?
  opt yes
    J->>DB: insert alerts type unconfirmed_dose, dedupe_key unconfirmed:patient:time
    J->>WA: escalate_caregiver to owners and co_caregivers except the patient,<br/>template dose_unconfirmed outside 24 h
    WA->>CG: patient has not confirmed
    J->>DB: alerts state sent, sent_at
  end
```

One dose event id in a button stands for its whole group: same patient, same `scheduled_for`. A late Taken also turns a `missed` dose into `taken`.

## 4. Expiry and refill alerts

```mermaid
sequenceDiagram
  autonumber
  participant CR as cron alerts.expiry_scan 09:00 IST
  participant J as jobs expiryScanJob
  participant DB as Postgres
  participant WA as WhatsApp Cloud API
  actor CG as Owners and co_caregivers

  CR->>J: alerts.expiry_scan
  J->>DB: strips joined to active medicines
  loop each strip
    J->>J: expiryAlertFor expiry_month, today IST<br/>usable through the last day of the printed month<br/>days left 30 or less expiry_30, 7 or less expiry_7, below 0 expired
    opt pieces_count known and an active schedule exists
      J->>DB: sum quantity of taken doses since the strip was added
      J->>J: days of stock = floor of pieces left / doses per day<br/>refill when 5 days or fewer
    end
    loop each alert due
      J->>DB: insert alerts type, dedupe_key type:strip_id on conflict do nothing
      alt already sent before
        J-->>J: skip
      else new
        J->>WA: text expiry_30, expiry_7, expired or refill_low<br/>templates expiry_soon, expired_strip, refill_alert outside 24 h
        WA->>CG: alert in the caregiver's language
        J->>DB: alerts state sent, sent_at
      end
    end
  end
```

## 5. Weekly digest

```mermaid
sequenceDiagram
  autonumber
  participant CR as cron digest.weekly Sunday 19:00 IST
  participant J as jobs digestJob
  participant DB as Postgres
  participant WA as WhatsApp Cloud API
  actor CG as Owners and co_caregivers

  CR->>J: digest.weekly
  J->>DB: patients with any dose_events
  loop each patient
    J->>DB: last 7 days: count total, taken, missed or skipped
    alt total is 0
      J-->>J: skip
    else
      J->>WA: text digest_weekly patient, taken, total, missed<br/>template weekly_digest outside 24 h
      WA->>CG: weekly summary
    end
  end
```

## 6. Label sheet

```mermaid
sequenceDiagram
  autonumber
  participant Q as pg-boss label.render
  participant J as jobs labelRenderJob
  participant DB as Postgres
  participant PDF as PdfRenderer
  participant R2 as R2 MediaStore
  participant WA as WhatsApp Cloud API
  actor CG as Requesting caregiver

  Q->>J: label.render householdId, jobId
  J->>DB: label_jobs by household_id and id, requester phone
  J->>DB: active medicines of the patient, latest strip, active schedule, all filtered by household_id
  J->>DB: mintQrToken per medicine, reuses the live qr_tokens row or inserts a new one, filtered by household_id
  J->>PDF: render(renderLabelSheetHtml of LabelModels, qrPayload = PUBLIC_BASE_URL/q/TOKEN)
  PDF-->>J: A4 PDF bytes
  J->>R2: put households/HID/labels/JOB.pdf
  J->>DB: label_jobs status rendered, r2_key
  J->>R2: signedUrl 1 h
  J->>WA: document pehchaan-labels.pdf, logged in outbound_messages kind document
  WA->>CG: PDF label sheet
  alt render or send fails
    J->>DB: label_jobs status failed, error
    J-->>Q: rethrow, retried per JOB_POLICY
  else
    J->>DB: label_jobs status sent
  end
```

## 6a. Public medicine page

```mermaid
sequenceDiagram
  autonumber
  actor PT as Anyone scanning the label QR
  participant API as api GET /q/:token
  participant DB as Postgres

  PT->>API: GET /q/TOKEN, no login
  API->>DB: qr_tokens by token, not revoked, medicine not stopped, with latest strip and active schedule
  alt unknown, revoked or stopped
    API-->>PT: 404 same body, X-Robots-Tag noindex, Cache-Control no-store
  else live
    API-->>PT: 200 HTML from buildLabelModel in the patient language, escaped, same headers
  end
```

## 7. Payments (planned, not built)

```mermaid
sequenceDiagram
  autonumber
  actor CG as Owner
  participant WA as WhatsApp Cloud API
  participant API as api
  participant RZ as Razorpay
  participant DB as Postgres

  CG->>WA: hits limit_reached on the free plan
  API->>RZ: planned: create subscription plan family_monthly 149 INR or family_yearly 1199 INR
  RZ-->>API: subscription id, short_url
  API->>DB: planned: insert subscriptions status created, razorpay_subscription_id
  API->>WA: planned: payment link, never card details in chat
  CG->>RZ: pays on Razorpay's page, UPI autopay or card
  RZ->>API: planned: POST /webhooks/razorpay subscription.activated, charged, halted, cancelled<br/>header X-Razorpay-Signature HMAC-SHA256 with RAZORPAY_WEBHOOK_SECRET
  API->>DB: planned: subscriptions.status, current_period_end, households.plan family or free
```
