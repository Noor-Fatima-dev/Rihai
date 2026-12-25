-- Day 2: family contact details, a case code to come back with, lawyer
-- profiles the family can see once their case is taken, and messages.
-- Run once in the Supabase SQL Editor, after 20261225000001_lawyer_actions.sql.

-- ---------- case code ----------
-- Family credential, together with their phone number. Unguessable enough for
-- a prototype; phone OTP replaces this later.
create function new_tracking_code() returns text
language sql volatile as $$
  select 'RH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5))
         || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 5));
$$;

alter table cases add column tracking_code text not null unique default new_tracking_code();

-- ---------- family contact details ----------
-- Kept apart from cases so a lawyer sees them only after taking the case.
create table case_contacts (
  case_id uuid primary key references cases on delete cascade,
  contact_name text not null,
  relationship text,
  -- Digits only, with country code: 923001234567.
  phone text not null check (phone ~ '^92[0-9]{9,10}$'),
  preferred_channel text not null default 'either'
    check (preferred_channel in ('call','whatsapp','either')),
  contact_language text check (contact_language in ('ur','pa','en')),
  best_time text
);

alter table case_contacts enable row level security;
grant select, insert, update on case_contacts to authenticated;

create policy "read contact: family or assigned lawyer" on case_contacts for select
  using (exists (select 1 from cases c where c.id = case_id
                 and (c.created_by = auth.uid() or c.assigned_lawyer = auth.uid())));
create policy "family adds contact" on case_contacts for insert
  with check (exists (select 1 from cases c where c.id = case_id and c.created_by = auth.uid()));
create policy "family updates contact" on case_contacts for update
  using (exists (select 1 from cases c where c.id = case_id and c.created_by = auth.uid()))
  with check (exists (select 1 from cases c where c.id = case_id and c.created_by = auth.uid()));

-- ---------- lawyer profiles ----------
alter table profiles add column phone text, add column organisation text;

grant update (full_name, phone, organisation) on profiles to authenticated;
create policy "update own profile" on profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- A family can read the profile of the lawyer who took their case, and only that.
create policy "family reads their lawyer" on profiles for select
  using (exists (select 1 from cases c
                 where c.assigned_lawyer = profiles.id and c.created_by = auth.uid()));

-- ---------- come back to a case ----------
-- Anyone who knows the case code AND the phone number given with it takes over
-- the case on their current session. This is how a family opens their case
-- from another phone or after clearing their browser.
create function claim_case(p_code text, p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_case uuid;
begin
  if auth.uid() is null or public.is_lawyer() then return null; end if;
  select c.id into v_case
  from public.cases c join public.case_contacts k on k.case_id = c.id
  where c.tracking_code = upper(trim(p_code)) and k.phone = p_phone;
  if v_case is null then
    perform pg_sleep(1);  -- slows down guessing
    return null;
  end if;
  update public.cases set created_by = auth.uid() where id = v_case;
  insert into public.activity_log (case_id, user_id, action)
  values (v_case, auth.uid(), 'case_reopened');
  return v_case;
end $$;

revoke all on function claim_case(text, text) from public, anon;
grant execute on function claim_case(text, text) to authenticated;

-- ---------- messages ----------
create table messages (
  id bigint generated always as identity primary key,
  case_id uuid not null references cases on delete cascade,
  sender_id uuid not null default auth.uid() references profiles,
  from_family boolean not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index on messages (case_id);

alter table messages enable row level security;
grant select, insert on messages to authenticated;

create policy "read case messages" on messages for select
  using (exists (select 1 from cases c where c.id = case_id
                 and (c.created_by = auth.uid() or c.assigned_lawyer = auth.uid())));

-- Messages open once a lawyer has taken the case. from_family must match who is sending.
create policy "send case message" on messages for insert
  with check (sender_id = auth.uid() and exists (
    select 1 from cases c where c.id = case_id and c.assigned_lawyer is not null
    and ((from_family and c.created_by = auth.uid())
      or (not from_family and c.assigned_lawyer = auth.uid()))));
