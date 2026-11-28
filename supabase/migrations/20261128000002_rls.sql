-- Row-level security: a signed-in dashboard user sees only households they belong to.
-- The API server and worker use the service role, which bypasses RLS.

create or replace function public.member_role(p_household_id uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select role from public.members
  where household_id = p_household_id and user_id = auth.uid()
  limit 1
$$;

create or replace function public.can_read(p_household_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select public.member_role(p_household_id) is not null $$;

create or replace function public.can_write(p_household_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select public.member_role(p_household_id) in ('owner', 'co_caregiver') $$;

alter table public.households enable row level security;
create policy households_read on public.households for select to authenticated using (public.can_read(id));
create policy households_update on public.households for update to authenticated
  using (public.member_role(id) = 'owner') with check (public.member_role(id) = 'owner');

alter table public.members enable row level security;
create policy members_read on public.members for select to authenticated using (public.can_read(household_id));
create policy members_owner_write on public.members for all to authenticated
  using (public.member_role(household_id) = 'owner') with check (public.member_role(household_id) = 'owner');

-- Tables where owner and co_caregiver write, everyone in the household reads.
do $$
declare t text;
begin
  foreach t in array array['patients', 'medicines', 'strips', 'reference_images', 'schedules',
                           'dose_events', 'identification_requests', 'alerts', 'consent_records', 'extractions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.can_read(household_id))', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.can_write(household_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.can_write(household_id)) with check (public.can_write(household_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.can_write(household_id))', t || '_delete', t);
  end loop;
end $$;

alter table public.subscriptions enable row level security;
create policy subscriptions_read on public.subscriptions for select to authenticated using (public.can_read(household_id));

alter table public.catalogue_entries enable row level security;
create policy catalogue_read on public.catalogue_entries for select to authenticated
  using (review_state in ('seeded', 'approved'));

-- Server-only: RLS on, no policies => only service role can touch them.
alter table public.conversations enable row level security;
alter table public.inbound_messages enable row level security;
alter table public.outbound_messages enable row level security;
