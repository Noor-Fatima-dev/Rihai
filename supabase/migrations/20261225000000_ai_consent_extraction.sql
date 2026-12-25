-- Day 2: separate consent for AI reading, FIR extraction tracking, and the
-- permission for a family to confirm facts on their own case.
-- Run once in the Supabase SQL Editor, after 20261224000000_init.sql.

-- ---------- consent ----------
-- Separate, optional consents. null = not given. The required consent to
-- store and share with lawyers stays in cases.consent_at.
alter table cases
  add column consent_ai_at timestamptz,      -- OK to send the FIR to Google's Gemini to be read
  add column consent_voice_at timestamptz;   -- OK to keep voice recordings

-- ---------- extraction tracking ----------
alter table documents
  add column extraction_status text not null default 'pending'
    check (extraction_status in ('pending','processing','done','failed','skipped')),
  add column extraction_error text,
  add column extraction_model text,
  add column extracted_at timestamptz;

-- The server route runs with the family's own session, so it may update only
-- the extraction columns of documents they uploaded. The extracted JSON is a
-- suggestion that a person confirms; the assessment never reads it directly.
grant update (extracted, extraction_status, extraction_error, extraction_model,
              extracted_at, transcript, language)
  on documents to authenticated;

create policy "update own document extraction" on documents for update
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

-- ---------- family confirms facts ----------
-- A family may correct and confirm the facts on their own case until a lawyer
-- is assigned. They can set status only to 'uploaded' or 'confirmed'; they
-- cannot change who owns the case, assign a lawyer or file an action.
grant update (person_name, police_station, sections, arrest_date, in_custody,
              bail_status, trial_concluded, sex, age, sick_or_infirm, has_lawyer,
              delay_caused_by_accused, fact_sources, status)
  on cases to authenticated;

create policy "owner confirms own case" on cases for update
  using (created_by = auth.uid() and assigned_lawyer is null
         and status in ('uploaded','confirmed','needs_review'))
  with check (created_by = auth.uid() and assigned_lawyer is null
              and status in ('uploaded','confirmed'));
