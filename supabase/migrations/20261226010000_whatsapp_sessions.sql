-- WhatsApp bot session state (Twilio Sandbox / Cloud API).
-- Accessed only by the server webhook using SUPABASE_SERVICE_ROLE_KEY.
-- Run once in the Supabase SQL Editor.

create table if not exists whatsapp_sessions (
  phone text primary key,
  owner_user_id uuid references profiles on delete set null,
  case_id uuid references cases on delete set null,
  stage text not null default 'consent' check (stage in ('consent', 'fir', 'questions', 'done')),
  question_id text,
  last_message_sid text,
  updated_at timestamptz not null default now()
);

create index if not exists whatsapp_sessions_case_id_idx on whatsapp_sessions (case_id);

alter table whatsapp_sessions enable row level security;
-- No policies on purpose: only the service role may read or write bot sessions.
