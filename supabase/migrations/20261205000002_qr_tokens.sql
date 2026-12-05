-- Opaque, revocable QR tokens: one live token per medicine. Public lookup goes through the server only.

create table public.qr_tokens (
  id            uuid primary key default gen_random_uuid(),
  household_id  uuid not null references public.households(id) on delete cascade,
  medicine_id   uuid not null references public.medicines(id) on delete cascade,
  token         text not null unique,   -- base64url of 16 random bytes, holds no ids
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index qr_tokens_household_idx on public.qr_tokens(household_id);
create unique index qr_tokens_live_idx on public.qr_tokens(medicine_id) where revoked_at is null;

alter table public.qr_tokens enable row level security;
create policy qr_tokens_read on public.qr_tokens for select to authenticated using (public.can_read(household_id));
