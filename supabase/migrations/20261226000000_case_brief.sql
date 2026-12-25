-- Case briefs: a formal draft a lawyer generates, edits and approves.
-- Run once in the Supabase SQL Editor, after 20261225000003_privacy.sql.
-- NOTE: written but not yet run against a database when this file was added.

alter table drafts
  add column source text not null default 'template' check (source in ('template', 'ai_assisted')),
  add column grounding text,                                   -- what the checks said about the AI paragraph
  add column created_by uuid references profiles default auth.uid();

-- A draft is the assigned lawyer's work. It was readable by anyone who could see the case,
-- which would have shown a family an unapproved legal draft, so that rule is replaced.
drop policy "read case drafts" on drafts;

grant insert (case_id, content, source, grounding) on drafts to authenticated;
grant update (content, approved_by, approved_at) on drafts to authenticated;

create policy "assigned lawyer reads drafts" on drafts for select
  using (exists (select 1 from cases c where c.id = case_id and c.assigned_lawyer = auth.uid()));

create policy "assigned lawyer adds drafts" on drafts for insert
  with check (
    created_by = auth.uid() and approved_by is null and approved_at is null
    and exists (select 1 from cases c where c.id = case_id and c.assigned_lawyer = auth.uid()));

-- Approving sets both approved fields, to the approving lawyer; anything else stays unapproved.
create policy "assigned lawyer edits or approves drafts" on drafts for update
  using (exists (select 1 from cases c where c.id = case_id and c.assigned_lawyer = auth.uid()))
  with check (
    exists (select 1 from cases c where c.id = case_id and c.assigned_lawyer = auth.uid())
    and ((approved_by is null and approved_at is null) or (approved_by = auth.uid() and approved_at is not null)));

-- Editing the text withdraws any approval: what was approved is what was read.
create function reset_draft_approval() returns trigger
language plpgsql as $$
begin
  if new.content is distinct from old.content then
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end $$;

create trigger drafts_reset_approval before update on drafts
for each row execute function reset_draft_approval();

-- Draft events appear in the case's activity history (written by the trigger, never directly).
create function log_draft_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.activity_log (case_id, user_id, action) values (new.case_id, auth.uid(), 'draft_generated');
  elsif new.approved_at is not null and old.approved_at is null then
    insert into public.activity_log (case_id, user_id, action) values (new.case_id, auth.uid(), 'draft_approved');
  end if;
  return new;
end $$;

create trigger drafts_activity after insert or update on drafts
for each row execute function log_draft_activity();
