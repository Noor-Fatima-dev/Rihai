-- Rihai initial schema.
-- Run once in the Supabase dashboard (SQL Editor) or with `supabase db push`.

drop table if exists ping;

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  role text not null default 'volunteer' check (role in ('volunteer','lawyer')),
  preferred_language text not null default 'ur' check (preferred_language in ('ur','en'))
);

create table cases (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references profiles,
  assigned_lawyer uuid references profiles,
  person_name text not null,
  police_station text,
  sections text[] not null default '{}',
  arrest_date date,
  in_custody boolean,
  bail_status text check (bail_status in ('none','granted_surety_unpaid','released')),
  -- Facts used by the assessment engine (lib/assessment). null = unknown;
  -- never fill these with a guess.
  trial_concluded boolean,
  sex text check (sex in ('male','female')),
  age int check (age between 0 and 120),
  sick_or_infirm boolean,
  has_lawyer boolean,
  delay_caused_by_accused boolean,
  -- Where each fact came from, e.g. {"arrest_date": "family", "sections": "fir"}.
  -- Values: 'fir' (read from the FIR, confirmed by a person), 'family', 'lawyer'.
  fact_sources jsonb not null default '{}',
  status text not null default 'uploaded' check (status in
    ('uploaded','confirmed','needs_review','lawyer_assigned','action_filed','closed')),
  consent_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases on delete cascade,
  created_by uuid not null default auth.uid() references profiles,
  kind text not null default 'fir' check (kind in ('fir','voice_note','other')),
  storage_path text not null,
  -- Language of the document or recording: Urdu, English or Punjabi.
  language text check (language in ('ur','en','pa')),
  -- Speech-to-text output for voice notes. The audio is always kept, even
  -- when transcription fails, so a lawyer can listen to it.
  transcript text,
  -- Raw AI reading. Confirmed facts are copied into cases, never read from here.
  extracted jsonb,
  created_at timestamptz not null default now()
);

create table drafts (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references cases on delete cascade,
  content text not null,
  approved_by uuid references profiles,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table activity_log (
  id bigint generated always as identity primary key,
  case_id uuid references cases on delete cascade,
  user_id uuid references profiles,
  action text not null,
  created_at timestamptz not null default now()
);

-- Foreign keys used in policies and dashboard queries.
create index on cases (created_by);
create index on cases (assigned_lawyer);
create index on documents (case_id);
create index on drafts (case_id);
create index on activity_log (case_id);

-- create a profile on signup (role always starts as 'volunteer';
-- lawyers are promoted by an admin, never from signup data)
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();

-- true if the signed-in user is a lawyer
create function is_lawyer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'lawyer'
  );
$$;

-- security
alter table profiles enable row level security;
alter table cases enable row level security;
alter table documents enable row level security;
alter table drafts enable row level security;
alter table activity_log enable row level security;

grant select on profiles to authenticated;
grant select, insert on cases, documents to authenticated;
grant select on drafts to authenticated;

create policy "own profile" on profiles for select using (id = auth.uid());

create policy "read my cases" on cases for select
  using (auth.uid() in (created_by, assigned_lawyer));
-- Lawyers see every case so the dashboard can rank unassigned ones.
create policy "lawyers read all cases" on cases for select
  using (is_lawyer());
create policy "add my case" on cases for insert
  with check (created_by = auth.uid() and assigned_lawyer is null
              and status = 'uploaded');

-- These rely on the cases policies above: the subquery only sees visible cases.
create policy "read case documents" on documents for select
  using (exists (select 1 from cases c where c.id = case_id));
create policy "add case documents" on documents for insert
  with check (created_by = auth.uid() and exists (select 1 from cases c
              where c.id = case_id and c.created_by = auth.uid()));

create policy "read case drafts" on drafts for select
  using (exists (select 1 from cases c where c.id = case_id));

-- File storage: private bucket, files stored as "<case_id>/<file name>".
insert into storage.buckets (id, name, public)
values ('case-documents', 'case-documents', false)
on conflict (id) do nothing;

create policy "upload to my case folder" on storage.objects for insert
  to authenticated
  with check (bucket_id = 'case-documents' and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[1] and c.created_by = auth.uid()));

create policy "read visible case files" on storage.objects for select
  to authenticated
  using (bucket_id = 'case-documents' and exists (
    select 1 from public.cases c
    where c.id::text = (storage.foldername(name))[1]));
