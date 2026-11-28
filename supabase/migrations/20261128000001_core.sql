-- Patti Pehchaan core schema. Every tenant row carries household_id (RLS in 0002).
-- Source of truth for docs/diagrams/er-diagram.md. Change both together.

create extension if not exists vector;
create extension if not exists pg_trgm;

-- Enumerations as check constraints (cheaper to evolve than PG enums).

create table public.households (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  plan        text not null default 'free' check (plan in ('free', 'family')),
  created_at  timestamptz not null default now()
);

create table public.members (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  user_id       uuid,                       -- auth.users.id once they log into the web dashboard
  phone         text not null,              -- E.164 without '+', as WhatsApp sends it (e.g. 919830012345)
  display_name  text,
  role          text not null check (role in ('owner', 'co_caregiver', 'viewer')),
  language      text not null default 'en' check (language in ('en', 'hi', 'bn')),
  created_at    timestamptz not null default now(),
  unique (household_id, phone)
);
create index members_user_id_idx on public.members(user_id);
create index members_phone_idx on public.members(phone);

create table public.patients (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  name           text not null,
  phone          text,                      -- null = no WhatsApp (labels + dashboard only)
  language       text not null default 'en' check (language in ('en', 'hi', 'bn')),
  timezone       text not null default 'Asia/Kolkata',
  meal_times     jsonb not null default '{"breakfast":"08:00","lunch":"13:00","dinner":"20:00"}',
  slot_times     jsonb not null default '{"morning":"08:00","afternoon":"13:00","night":"21:00"}',
  quiet_hours    jsonb not null default '{"start":"22:30","end":"07:00"}',
  consent_state  text not null default 'pending' check (consent_state in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at     timestamptz not null default now()
);
create index patients_household_idx on public.patients(household_id);

-- Global (not per household): seeded from NPPA / Jan Aushadhi public lists, plus approved user proposals.
create table public.catalogue_entries (
  id             uuid primary key default gen_random_uuid(),
  brand          text,                      -- null for pure generics (Jan Aushadhi)
  generic_name   text not null,
  salts          text[] not null default '{}',
  strength       text,
  form           text,
  manufacturer   text,
  aliases        text[] not null default '{}',
  mrp_inr        numeric(10, 2),
  pack_size      text,
  source         text not null check (source in ('nppa', 'jan_aushadhi', 'user', 'manual')),
  source_ref     text,                      -- row id / drug code in the source list
  review_state   text not null default 'seeded' check (review_state in ('seeded', 'user_proposed', 'approved', 'rejected')),
  search_text    text generated always as (lower(coalesce(brand, '') || ' ' || generic_name)) stored,
  created_at     timestamptz not null default now(),
  unique (source, source_ref)
);
create index catalogue_search_trgm_idx on public.catalogue_entries using gin (search_text gin_trgm_ops);

create table public.medicines (
  id                    uuid primary key default gen_random_uuid(),
  household_id          uuid not null references public.households(id) on delete cascade,
  patient_id            uuid not null references public.patients(id) on delete cascade,
  catalogue_entry_id    uuid references public.catalogue_entries(id) on delete set null,
  display_name          text not null,
  salts                 text[] not null default '{}',
  strength              text,
  form                  text,
  purpose_label         jsonb,              -- {"en": "...", "hi": "...", "bn": "..."}, caregiver-editable
  status                text not null default 'draft' check (status in ('draft', 'active', 'stopped')),
  created_by_member_id  uuid references public.members(id) on delete set null,
  created_at            timestamptz not null default now(),
  confirmed_at          timestamptz,
  stopped_at            timestamptz
);
create index medicines_household_idx on public.medicines(household_id);
create index medicines_patient_idx on public.medicines(patient_id);

-- One physical strip/box. A medicine can have many (different batch/expiry).
create table public.strips (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  medicine_id    uuid not null references public.medicines(id) on delete cascade,
  batch          text,
  expiry_month   date,                      -- first day of expiry month (strips print MM/YYYY)
  expiry_raw     text,                      -- exactly as read, for audit
  manufacturer   text,
  pieces_count   integer check (pieces_count is null or pieces_count >= 0),
  source         text not null check (source in ('caregiver_photo', 'chemist_label', 'manual')),
  created_at     timestamptz not null default now()
);
create index strips_household_idx on public.strips(household_id);
create index strips_medicine_idx on public.strips(medicine_id);
create index strips_expiry_idx on public.strips(expiry_month);

create table public.reference_images (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  strip_id       uuid not null references public.strips(id) on delete cascade,
  r2_key         text not null unique,
  mime_type      text not null,
  sha256         text not null,
  view_type      text not null check (view_type in ('front', 'back', 'box', 'prescription', 'piece', 'loose_tablet', 'unknown')),
  embedding      vector(1408),              -- Vertex multimodalembedding@001 dimension; null until embedded
  created_at     timestamptz not null default now()
);
create index reference_images_household_idx on public.reference_images(household_id);
create index reference_images_embedding_idx on public.reference_images using hnsw (embedding vector_cosine_ops);

create table public.extractions (
  id                    uuid primary key default gen_random_uuid(),
  household_id          uuid not null references public.households(id) on delete cascade,
  strip_id              uuid references public.strips(id) on delete set null,
  input_r2_keys         text[] not null,
  model                 text not null,
  fields                jsonb not null,     -- ExtractionFields (packages/shared/src/extraction.ts)
  needs_retake_reason   text,
  catalogue_entry_id    uuid references public.catalogue_entries(id) on delete set null,
  catalogue_score       real,
  latency_ms            integer,
  created_at            timestamptz not null default now()
);
create index extractions_household_idx on public.extractions(household_id);

create table public.schedules (
  id                uuid primary key default gen_random_uuid(),
  household_id      uuid not null references public.households(id) on delete cascade,
  medicine_id       uuid not null references public.medicines(id) on delete cascade,
  slots             jsonb not null,         -- [{"slot":"morning","food":"after","quantity":1}]
  frequency         jsonb not null default '{"kind":"daily"}',  -- daily | {"kind":"weekly","weekdays":[0..6]} | {"kind":"alternate"}
  start_date        date not null,
  end_date          date,                   -- null = ongoing
  doctor_note       text,
  author_member_id  uuid references public.members(id) on delete set null,
  active            boolean not null default true,
  created_at        timestamptz not null default now()
);
create index schedules_household_idx on public.schedules(household_id);
create index schedules_medicine_idx on public.schedules(medicine_id);

create table public.dose_events (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  patient_id     uuid not null references public.patients(id) on delete cascade,
  schedule_id    uuid not null references public.schedules(id) on delete cascade,
  medicine_id    uuid not null references public.medicines(id) on delete cascade,
  slot           text not null check (slot in ('morning', 'afternoon', 'night')),
  scheduled_for  timestamptz not null,
  status         text not null default 'pending' check (status in ('pending', 'taken', 'skipped', 'missed', 'snoozed')),
  confirmed_at   timestamptz,
  channel        text check (channel in ('whatsapp', 'dashboard')),
  skip_reason    text,
  created_at     timestamptz not null default now(),
  unique (schedule_id, slot, scheduled_for)
);
create index dose_events_patient_time_idx on public.dose_events(patient_id, scheduled_for);

create table public.identification_requests (
  id                   uuid primary key default gen_random_uuid(),
  household_id         uuid not null references public.households(id) on delete cascade,
  patient_id           uuid references public.patients(id) on delete set null,
  asked_by_phone       text not null,
  query_r2_key         text not null,
  candidates           jsonb not null,      -- [{"medicine_id","knn_score","rerank_score","score"}]
  decision             text not null check (decision in ('answer', 'ask_chemist', 'not_in_cabinet')),
  chosen_medicine_id   uuid references public.medicines(id) on delete set null,
  top_score            real,
  margin               real,
  caregiver_feedback   text check (caregiver_feedback in ('correct', 'wrong')),
  corrected_medicine_id uuid references public.medicines(id) on delete set null,
  created_at           timestamptz not null default now()
);
create index identification_household_idx on public.identification_requests(household_id);

create table public.alerts (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  type           text not null check (type in ('expiry_30', 'expiry_7', 'expired', 'refill', 'unconfirmed_dose', 'duplicate_salt')),
  medicine_id    uuid references public.medicines(id) on delete cascade,
  strip_id       uuid references public.strips(id) on delete cascade,
  dose_event_id  uuid references public.dose_events(id) on delete cascade,
  state          text not null default 'open' check (state in ('open', 'sent', 'resolved')),
  dedupe_key     text not null unique,      -- e.g. expiry_30:<strip_id>
  created_at     timestamptz not null default now(),
  sent_at        timestamptz
);
create index alerts_household_idx on public.alerts(household_id);

create table public.consent_records (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid not null references public.households(id) on delete cascade,
  patient_id     uuid not null references public.patients(id) on delete cascade,
  version        text not null,
  accepted_at    timestamptz,
  withdrawn_at   timestamptz,
  channel        text not null check (channel in ('whatsapp', 'dashboard')),
  created_at     timestamptz not null default now()
);

create table public.subscriptions (
  id                         uuid primary key default gen_random_uuid(),
  household_id               uuid not null references public.households(id) on delete cascade,
  plan                       text not null check (plan in ('family_monthly', 'family_yearly')),
  razorpay_subscription_id   text unique,
  status                     text not null check (status in ('created', 'active', 'past_due', 'cancelled')),
  current_period_end         timestamptz,
  created_at                 timestamptz not null default now()
);

-- Server-only tables (no household RLS policies; service role only).

create table public.conversations (
  phone            text primary key,
  household_id     uuid references public.households(id) on delete cascade,
  member_id        uuid references public.members(id) on delete cascade,
  state            text not null default 'new',
  context          jsonb not null default '{}',
  language         text check (language in ('en', 'hi', 'bn')),
  last_inbound_at  timestamptz,
  updated_at       timestamptz not null default now()
);

create table public.inbound_messages (
  wa_message_id  text primary key,          -- Meta message id; dedupes webhook retries
  phone          text not null,
  type           text not null,
  received_at    timestamptz not null default now()
);

create table public.outbound_messages (
  id             uuid primary key default gen_random_uuid(),
  household_id   uuid references public.households(id) on delete set null,
  to_phone       text not null,
  kind           text not null check (kind in ('text', 'buttons', 'list', 'template', 'image', 'document', 'audio')),
  template_name  text,
  payload        jsonb not null,
  wa_message_id  text,
  status         text not null default 'sent' check (status in ('sent', 'failed')),
  error          text,
  created_at     timestamptz not null default now()
);
