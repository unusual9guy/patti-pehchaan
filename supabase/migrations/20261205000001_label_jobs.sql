-- Label requests: one row per rendered label sheet (patient, medicines, copies, language, PDF in R2).

create table public.label_jobs (
  id                      uuid primary key default gen_random_uuid(),
  household_id            uuid not null references public.households(id) on delete cascade,
  patient_id              uuid not null references public.patients(id) on delete cascade,
  medicine_ids            uuid[] not null default '{}',
  copies                  jsonb not null default '{}',   -- medicine_id -> number of copies
  language                text not null default 'en' check (language in ('en', 'hi', 'bn')),
  status                  text not null default 'queued' check (status in ('queued', 'rendered', 'sent', 'failed')),
  r2_key                  text,                           -- households/HID/labels/UUID.pdf
  error                   text,
  requested_by_member_id  uuid references public.members(id) on delete set null,
  created_at              timestamptz not null default now()
);
create index label_jobs_household_idx on public.label_jobs(household_id);

alter table public.label_jobs enable row level security;
create policy label_jobs_read on public.label_jobs for select to authenticated using (public.can_read(household_id));
create policy label_jobs_insert on public.label_jobs for insert to authenticated with check (public.can_write(household_id));
create policy label_jobs_update on public.label_jobs for update to authenticated using (public.can_write(household_id)) with check (public.can_write(household_id));
create policy label_jobs_delete on public.label_jobs for delete to authenticated using (public.can_write(household_id));
