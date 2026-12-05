# Entity relationships

Exact mirror of `supabase/migrations/20261128000001_core.sql`. Every table is in schema `public`. Types are Postgres types. `PK` primary key, `FK` foreign key, `UK` unique. Comments give defaults, checks and the `on delete` rule. Change the migration and this file together.

```mermaid
erDiagram
  households ||--o{ members : "has"
  households ||--o{ patients : "has"
  households ||--o{ medicines : "owns"
  households ||--o{ strips : "owns"
  households ||--o{ reference_images : "owns"
  households ||--o{ extractions : "owns"
  households ||--o{ schedules : "owns"
  households ||--o{ dose_events : "owns"
  households ||--o{ identification_requests : "owns"
  households ||--o{ alerts : "owns"
  households ||--o{ label_jobs : "owns"
  patients ||--o{ label_jobs : "labelled for"
  members |o--o{ label_jobs : "requested_by_member_id"
  households ||--o{ qr_tokens : "owns"
  medicines ||--o{ qr_tokens : "labelled by"
  households ||--o{ consent_records : "owns"
  households ||--o{ subscriptions : "pays via"
  households |o--o{ conversations : "linked once signed up"
  households |o--o{ outbound_messages : "logged for"
  members |o--o{ conversations : "speaks as"
  members |o--o{ medicines : "created_by_member_id"
  members |o--o{ schedules : "author_member_id"
  patients ||--o{ medicines : "takes"
  patients ||--o{ dose_events : "has"
  patients |o--o{ identification_requests : "asked for"
  patients ||--o{ consent_records : "gives"
  catalogue_entries |o--o{ medicines : "matched to"
  catalogue_entries |o--o{ extractions : "matched to"
  medicines ||--o{ strips : "physical packs"
  medicines ||--o{ schedules : "timed by"
  medicines ||--o{ dose_events : "dosed as"
  medicines |o--o{ identification_requests : "chosen or corrected"
  medicines |o--o{ alerts : "about"
  strips ||--o{ reference_images : "photographed as"
  strips |o--o{ extractions : "read as"
  strips |o--o{ alerts : "about"
  schedules ||--o{ dose_events : "expands to"
  dose_events |o--o{ alerts : "unconfirmed"

  households {
    uuid id PK "default gen_random_uuid()"
    text name "not null"
    text plan "free or family, default free"
    timestamptz created_at "default now()"
  }
  members {
    uuid id PK
    uuid household_id FK "households.id, on delete cascade"
    uuid user_id "auth.users.id once on the dashboard, indexed"
    text phone "E.164 without plus, indexed, UK with household_id"
    text display_name "nullable"
    text role "owner, co_caregiver or viewer"
    text language "en, hi or bn, default en"
    timestamptz created_at
  }
  patients {
    uuid id PK
    uuid household_id FK "households.id, cascade, indexed"
    text name "not null"
    text phone "null means no WhatsApp"
    text language "en, hi or bn, default en"
    text timezone "default Asia/Kolkata"
    jsonb meal_times "breakfast 08:00, lunch 13:00, dinner 20:00"
    jsonb slot_times "morning 08:00, afternoon 13:00, night 21:00"
    jsonb quiet_hours "start 22:30, end 07:00"
    text consent_state "pending, accepted, declined, withdrawn"
    timestamptz created_at
  }
  catalogue_entries {
    uuid id PK
    text brand "null for pure generics"
    text generic_name "not null"
    text_array salts "text[], default empty"
    text strength
    text form
    text manufacturer
    text_array aliases "text[], default empty"
    numeric mrp_inr "numeric 10,2"
    text pack_size
    text source "nppa, jan_aushadhi, user, manual"
    text source_ref "UK with source"
    text review_state "seeded, user_proposed, approved, rejected"
    text search_text "generated lower brand plus generic_name, gin trgm index"
    timestamptz created_at
  }
  medicines {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid patient_id FK "patients.id, cascade, indexed"
    uuid catalogue_entry_id FK "catalogue_entries.id, set null"
    text display_name "not null"
    text_array salts "text[]"
    text strength
    text form
    jsonb purpose_label "en, hi, bn caregiver-editable"
    text status "draft, active, stopped, default draft"
    uuid created_by_member_id FK "members.id, set null"
    timestamptz created_at
    timestamptz confirmed_at
    timestamptz stopped_at
  }
  strips {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid medicine_id FK "medicines.id, cascade, indexed"
    text batch
    date expiry_month "first day of the printed month, indexed"
    text expiry_raw "exactly as read"
    text manufacturer
    integer pieces_count "null or at least 0"
    text source "caregiver_photo, chemist_label, manual"
    timestamptz created_at
  }
  reference_images {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid strip_id FK "strips.id, cascade"
    text r2_key UK "households/HID/strips/UUID.ext"
    text mime_type
    text sha256
    text view_type "front, back, box, prescription, piece, loose_tablet, unknown"
    vector_1408 embedding "pgvector vector(1408), null until image.embed, hnsw cosine index"
    timestamptz created_at
  }
  extractions {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid strip_id FK "strips.id, set null"
    text_array input_r2_keys "text[], empty for a retake"
    text model
    jsonb fields "ExtractionFields plus confidences"
    text needs_retake_reason "null when readable"
    uuid catalogue_entry_id FK "catalogue_entries.id, set null"
    real catalogue_score
    integer latency_ms
    timestamptz created_at
  }
  schedules {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid medicine_id FK "medicines.id, cascade, indexed"
    jsonb slots "list of slot, food, quantity"
    jsonb frequency "kind daily, weekly with weekdays, alternate"
    date start_date "not null"
    date end_date "null means ongoing"
    text doctor_note
    uuid author_member_id FK "members.id, set null"
    boolean active "default true"
    timestamptz created_at
  }
  dose_events {
    uuid id PK
    uuid household_id FK "cascade"
    uuid patient_id FK "patients.id, cascade"
    uuid schedule_id FK "schedules.id, cascade, UK with slot and scheduled_for"
    uuid medicine_id FK "medicines.id, cascade"
    text slot "morning, afternoon, night"
    timestamptz scheduled_for "index with patient_id"
    text status "pending, taken, skipped, missed, snoozed"
    timestamptz confirmed_at
    text channel "whatsapp or dashboard"
    text skip_reason
    timestamptz created_at
  }
  identification_requests {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid patient_id FK "patients.id, set null"
    text asked_by_phone "not null"
    text query_r2_key "households/HID/queries/UUID.ext"
    jsonb candidates "medicine_id, knn_score, rerank_score, score"
    text decision "answer, ask_chemist, not_in_cabinet"
    uuid chosen_medicine_id FK "medicines.id, set null"
    real top_score
    real margin
    text caregiver_feedback "correct or wrong"
    uuid corrected_medicine_id FK "medicines.id, set null"
    timestamptz created_at
  }
  alerts {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    text type "expiry_30, expiry_7, expired, refill, unconfirmed_dose, duplicate_salt"
    uuid medicine_id FK "medicines.id, cascade"
    uuid strip_id FK "strips.id, cascade"
    uuid dose_event_id FK "dose_events.id, cascade"
    text state "open, sent, resolved, default open"
    text dedupe_key UK "type:strip_id or unconfirmed:patient:time"
    timestamptz created_at
    timestamptz sent_at
  }
  label_jobs {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid patient_id FK "patients.id, cascade"
    uuid_array medicine_ids "uuid[], default empty"
    jsonb copies "medicine_id to copy count"
    text language "en, hi or bn, default en"
    text status "queued, rendered, sent, failed, default queued"
    text r2_key "households/HID/labels/UUID.pdf, null until rendered"
    text error
    uuid requested_by_member_id FK "members.id, set null"
    timestamptz created_at
  }
  qr_tokens {
    uuid id PK
    uuid household_id FK "cascade, indexed"
    uuid medicine_id FK "medicines.id, cascade, one live token each"
    text token UK "base64url of 16 random bytes, no ids"
    timestamptz revoked_at "null while live"
    timestamptz created_at
  }
  consent_records {
    uuid id PK
    uuid household_id FK "cascade"
    uuid patient_id FK "patients.id, cascade"
    text version "2026-11-28.v1"
    timestamptz accepted_at
    timestamptz withdrawn_at
    text channel "whatsapp or dashboard"
    timestamptz created_at
  }
  subscriptions {
    uuid id PK
    uuid household_id FK "cascade"
    text plan "family_monthly or family_yearly"
    text razorpay_subscription_id UK
    text status "created, active, past_due, cancelled"
    timestamptz current_period_end
    timestamptz created_at
  }
  conversations {
    text phone PK "server only, RLS on with no policy"
    uuid household_id FK "households.id, cascade"
    uuid member_id FK "members.id, cascade"
    text state "default new, see conversation-state-machine.md"
    jsonb context "medicineId, slots, resume"
    text language "en, hi or bn"
    timestamptz last_inbound_at "opens the 24 h window"
    timestamptz updated_at
  }
  inbound_messages {
    text wa_message_id PK "Meta message id, dedupes retries, server only"
    text phone "not null"
    text type "text, image, action, unsupported"
    timestamptz received_at
  }
  outbound_messages {
    uuid id PK "server only"
    uuid household_id FK "households.id, set null"
    text to_phone "not null"
    text kind "text, buttons, list, template, image, document, audio"
    text template_name
    jsonb payload "the OutMsg sent"
    text wa_message_id
    text status "sent or failed"
    text error
    timestamptz created_at
  }
```

`text_array` is Postgres `text[]` and `vector_1408` is pgvector `vector(1408)`; Mermaid type names stay single plain tokens. Migrations: `20261128000001_core.sql` (tables), `0002_rls.sql`, `0003_functions.sql`, `20261205000001_label_jobs.sql` (label_jobs, table and RLS), `20261205000002_qr_tokens.sql` (qr_tokens, table and RLS).

## Database functions

| Function | Args | Returns | Used by |
|---|---|---|---|
| `match_reference_images` | `p_household_id uuid`, `p_embedding vector(1408)`, `p_k int default 20` | `reference_image_id, strip_id, medicine_id, similarity real` (1 minus cosine distance), active medicines of that household only | identification |
| `match_catalogue` | `p_query text`, `p_limit int default 5` | `id, brand, generic_name, salts, strength, form, manufacturer, score real` (pg_trgm similarity), only `seeded` or `approved` rows | capture |
| `member_role`, `can_read`, `can_write` | `p_household_id uuid` | role text or boolean for `auth.uid()` | RLS policies |

## Row-level security

| Tables | Read | Write |
|---|---|---|
| households | members | owner (update) |
| members | members | owner |
| patients, medicines, strips, reference_images, schedules, dose_events, identification_requests, alerts, consent_records, extractions, label_jobs | members | owner, co_caregiver |
| qr_tokens | members | server only (service role) |
| subscriptions | members | server only |
| catalogue_entries | any signed-in user, `seeded` or `approved` rows | server only |
| conversations, inbound_messages, outbound_messages | nobody | server only (service role) |
