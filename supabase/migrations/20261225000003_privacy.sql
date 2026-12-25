-- Day 2: privacy features. Run once in the Supabase SQL Editor, after
-- 20261225000002_contact_tracking_messages.sql.

-- ---------- which wording of the consent was agreed ----------
alter table cases add column consent_version text;

-- ---------- access log: who opened a case ----------
-- A family can see when lawyers opened their case. Lawyers cannot write to this
-- table directly: entries come only from log_case_view(), which checks the
-- caller and records each lawyer / case / action at most once per 30 minutes.
create table access_log (
  id bigint generated always as identity primary key,
  case_id uuid not null references cases on delete cascade,
  user_id uuid not null references profiles,
  action text not null check (action in ('viewed_case','viewed_contact')),
  created_at timestamptz not null default now()
);
create index on access_log (case_id);

alter table access_log enable row level security;
grant select on access_log to authenticated;

create policy "family reads who viewed their case" on access_log for select
  using (exists (select 1 from cases c where c.id = case_id and c.created_by = auth.uid()));

create function log_case_view(p_case uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_lawyer() then return; end if;
  if p_action not in ('viewed_case','viewed_contact') then return; end if;
  if not exists (select 1 from public.cases where id = p_case) then return; end if;
  -- Contact details are only open to the lawyer who took the case.
  if p_action = 'viewed_contact' and not exists (
    select 1 from public.cases where id = p_case and assigned_lawyer = auth.uid()) then return;
  end if;
  if exists (select 1 from public.access_log
             where case_id = p_case and user_id = auth.uid() and action = p_action
               and created_at > now() - interval '30 minutes') then return;
  end if;
  insert into public.access_log (case_id, user_id, action) values (p_case, auth.uid(), p_action);
end $$;

revoke all on function log_case_view(uuid, text) from public, anon;
grant execute on function log_case_view(uuid, text) to authenticated;

-- ---------- a family can delete their case and files ----------
grant delete on cases to authenticated;

-- Deleting a case also deletes its documents, contact details, messages,
-- activity and access log (all cascade).
create policy "family deletes own case" on cases for delete
  using (created_by = auth.uid());

-- Files must be removed before the case row, while the case still shows who owns them.
create policy "delete own case files" on storage.objects for delete
  to authenticated
  using (bucket_id = 'case-documents' and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[1] and c.created_by = auth.uid()));

-- A record that a deletion happened, with no personal data in it.
create table deletion_log (
  id bigint generated always as identity primary key,
  tracking_code text not null,
  had_lawyer boolean not null,
  deleted_at timestamptz not null default now()
);
alter table deletion_log enable row level security;  -- no policies: written by the trigger only

create function log_case_deletion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.deletion_log (tracking_code, had_lawyer)
  values (old.tracking_code, old.assigned_lawyer is not null);
  return old;
end $$;

create trigger cases_deletion before delete on cases
for each row execute function log_case_deletion();

-- ---------- fix: reopening a case must also move its documents ----------
-- Without this, a family who reopens a case on a new device could not finish
-- reading a FIR they had uploaded on the old one.
create or replace function claim_case(p_code text, p_phone text) returns uuid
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
  update public.documents set created_by = auth.uid() where case_id = v_case;
  insert into public.activity_log (case_id, user_id, action)
  values (v_case, auth.uid(), 'case_reopened');
  return v_case;
end $$;
