-- Day 2: lawyers take and progress cases, and every case keeps an activity log.
-- Run once in the Supabase SQL Editor, after 20261225000000_ai_consent_extraction.sql.

-- ---------- lawyers take and progress cases ----------
grant update (assigned_lawyer) on cases to authenticated;

-- A lawyer may update a case that is unassigned or already theirs, and the
-- result must be assigned to them with a lawyer-stage status. Families keep
-- their own policy ("owner confirms own case"), which requires no lawyer, so
-- a family member cannot assign a lawyer or move a case along.
create policy "lawyers take and progress cases" on cases for update
  using (is_lawyer() and (assigned_lawyer is null or assigned_lawyer = auth.uid()))
  with check (is_lawyer() and assigned_lawyer = auth.uid()
              and status in ('lawyer_assigned','action_filed','closed'));

-- ---------- activity log ----------
-- Written only by this trigger, never directly by users, so entries can't be forged.
grant select on activity_log to authenticated;

create policy "read case activity" on activity_log for select
  using (exists (select 1 from cases c where c.id = case_id));

create function log_case_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.activity_log (case_id, user_id, action)
    values (new.id, auth.uid(), 'case_created');
    return new;
  end if;
  if new.assigned_lawyer is distinct from old.assigned_lawyer then
    insert into public.activity_log (case_id, user_id, action)
    values (new.id, auth.uid(), 'lawyer_assigned');
  end if;
  if new.status is distinct from old.status then
    insert into public.activity_log (case_id, user_id, action)
    values (new.id, auth.uid(), 'status:' || new.status);
  end if;
  return new;
end $$;

create trigger cases_activity after insert or update on cases
for each row execute function log_case_activity();
