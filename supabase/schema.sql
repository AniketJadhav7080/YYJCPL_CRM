-- ============================================================================
-- YYJCPL CRM - Database Schema
-- Run this in the Supabase SQL Editor (Dashboard > SQL Editor > New query)
-- ============================================================================

-- Extensions
create extension if not exists "pgcrypto";

-- ============================================================================
-- ENUMS
-- ============================================================================
create type user_role as enum (
  'super_admin',
  'director',
  'hr_manager',
  'recruiter',
  'sales_executive',
  'franchise_owner',
  'accountant',
  'client'
);

create type requirement_status as enum ('open', 'in_progress', 'on_hold', 'closed');
create type priority_level as enum ('low', 'medium', 'high', 'urgent');
create type pipeline_stage as enum (
  'applied',
  'screening',
  'interview_scheduled',
  'selected',
  'offered',
  'joined',
  'rejected'
);
create type interview_result as enum ('pending', 'passed', 'failed', 'on_hold');
create type invoice_status as enum ('draft', 'sent', 'paid', 'overdue', 'cancelled');
create type placement_status as enum ('active', 'inactive', 'replaced', 'exited');
create type attendance_status as enum ('present', 'absent', 'half_day', 'leave', 'holiday');
create type leave_status as enum ('pending', 'approved', 'rejected');
create type lead_status as enum ('new', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost');
create type deal_stage as enum ('prospecting', 'qualified', 'proposal', 'negotiation', 'closed_won', 'closed_lost');
create type transaction_type as enum ('income', 'expense');
create type notification_channel as enum ('whatsapp', 'email', 'sms');
create type notification_status as enum ('pending', 'sent', 'failed');
create type client_status as enum ('active', 'inactive', 'blacklisted');
create type candidate_status as enum ('available', 'shortlisted', 'placed', 'not_interested');
create type franchise_status as enum ('active', 'inactive', 'terminated');
create type doc_category as enum (
  'offer_letter',
  'appointment_letter',
  'agreement',
  'gst',
  'pan',
  'certificate',
  'digital_signature',
  'other'
);

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- PROFILES (auth.users extension)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  email text,
  role user_role not null default 'recruiter',
  phone text,
  avatar_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', new.email));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- MODULE 2: CLIENT MANAGEMENT
-- ============================================================================
create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  company_name text not null,
  industry text,
  website text,
  gst_number text,
  address text,
  city text,
  state text,
  country text default 'India',
  status client_status not null default 'active',
  account_manager_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  name text not null,
  designation text,
  email text,
  phone text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.client_agreements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  agreement_type text,
  start_date date,
  end_date date,
  value numeric(12,2),
  document_url text,
  status requirement_status not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists public.client_followups (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  followup_date timestamptz not null default now(),
  notes text,
  next_followup_date timestamptz,
  done_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.client_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  file_name text not null,
  file_url text not null,
  file_type text,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 3: CANDIDATE MANAGEMENT
-- ============================================================================
create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text,
  phone text,
  skills text[] default '{}',
  experience_years numeric(4,1),
  current_location text,
  preferred_location text,
  current_ctc numeric(12,2),
  expected_ctc numeric(12,2),
  notice_period text,
  resume_url text,
  status candidate_status not null default 'available',
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 4: REQUIREMENT MANAGEMENT
-- ============================================================================
create table if not exists public.requirements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  title text not null,
  description text,
  job_role text,
  skills_required text[] default '{}',
  experience_min numeric(4,1),
  experience_max numeric(4,1),
  salary_min numeric(12,2),
  salary_max numeric(12,2),
  location text,
  vacancy_count integer not null default 1,
  priority priority_level not null default 'medium',
  deadline date,
  assigned_recruiter_id uuid references public.profiles(id) on delete set null,
  status requirement_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 5: RECRUITMENT PIPELINE
-- ============================================================================
create table if not exists public.pipeline (
  id uuid primary key default gen_random_uuid(),
  requirement_id uuid not null references public.requirements(id) on delete cascade,
  candidate_id uuid not null references public.candidates(id) on delete cascade,
  stage pipeline_stage not null default 'applied',
  applied_date timestamptz not null default now(),
  stage_updated_at timestamptz not null default now(),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requirement_id, candidate_id)
);

create table if not exists public.interviews (
  id uuid primary key default gen_random_uuid(),
  pipeline_id uuid not null references public.pipeline(id) on delete cascade,
  scheduled_at timestamptz not null,
  interview_type text,
  round_number integer not null default 1,
  interviewer_id uuid references public.profiles(id) on delete set null,
  meeting_link text,
  feedback text,
  result interview_result not null default 'pending',
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 6: STAFFING MANAGEMENT
-- ============================================================================
create table if not exists public.placements (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.candidates(id) on delete restrict,
  client_id uuid not null references public.clients(id) on delete restrict,
  requirement_id uuid references public.requirements(id) on delete set null,
  designation text,
  joining_date date,
  contract_start date,
  contract_end date,
  monthly_salary numeric(12,2),
  billing_rate numeric(12,2),
  status placement_status not null default 'active',
  replaced_by uuid references public.placements(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_attendance (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete cascade,
  attendance_date date not null,
  status attendance_status not null default 'present',
  check_in time,
  check_out time,
  created_at timestamptz not null default now(),
  unique (placement_id, attendance_date)
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  placement_id uuid references public.placements(id) on delete set null,
  invoice_number text not null unique,
  invoice_date date not null default current_date,
  due_date date,
  amount numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  status invoice_status not null default 'draft',
  items jsonb default '[]',
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 7: FRANCHISE PANEL
-- ============================================================================
create table if not exists public.franchises (
  id uuid primary key default gen_random_uuid(),
  franchise_name text not null,
  owner_name text,
  owner_user_id uuid references public.profiles(id) on delete set null,
  email text,
  phone text,
  city text,
  state text,
  commission_rate numeric(5,2) not null default 0,
  agreement_start date,
  agreement_end date,
  status franchise_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.franchise_leads (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  lead_name text not null,
  contact text,
  requirement_id uuid references public.requirements(id) on delete set null,
  status lead_status not null default 'new',
  commission_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.franchise_trainings (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  training_name text not null,
  description text,
  scheduled_date timestamptz,
  completed boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 8: HRMS (Internal Employees)
-- ============================================================================
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  employee_code text unique,
  full_name text not null,
  email text,
  phone text,
  department text,
  designation text,
  joining_date date,
  monthly_salary numeric(12,2),
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employee_attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  attendance_date date not null,
  status attendance_status not null default 'present',
  check_in time,
  check_out time,
  created_at timestamptz not null default now(),
  unique (employee_id, attendance_date)
);

create table if not exists public.employee_leaves (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  leave_type text not null,
  from_date date not null,
  to_date date not null,
  reason text,
  status leave_status not null default 'pending',
  approved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.payroll (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  month integer not null,
  year integer not null,
  basic numeric(12,2) not null default 0,
  allowances numeric(12,2) not null default 0,
  deductions numeric(12,2) not null default 0,
  net_salary numeric(12,2) not null default 0,
  status text not null default 'generated',
  generated_at timestamptz not null default now(),
  unique (employee_id, month, year)
);

-- ============================================================================
-- MODULE 9: SALES CRM
-- ============================================================================
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  lead_name text not null,
  company text,
  email text,
  phone text,
  source text,
  status lead_status not null default 'new',
  assigned_to uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.lead_followups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  followup_date timestamptz not null default now(),
  notes text,
  next_followup_date timestamptz,
  done_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.quotations (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  quote_number text not null unique,
  quote_date date not null default current_date,
  amount numeric(12,2) not null default 0,
  status text not null default 'draft',
  items jsonb default '[]',
  created_at timestamptz not null default now()
);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  title text not null,
  value numeric(12,2) not null default 0,
  stage deal_stage not null default 'prospecting',
  expected_close_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sales_payments (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid references public.deals(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  amount numeric(12,2) not null default 0,
  payment_date date not null default current_date,
  method text,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 10: ACCOUNTS
-- ============================================================================
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  type transaction_type not null,
  category text,
  description text,
  amount numeric(12,2) not null default 0,
  transaction_date date not null default current_date,
  reference text,
  invoice_id uuid references public.invoices(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references public.invoices(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  amount numeric(12,2) not null default 0,
  receipt_date date not null default current_date,
  method text,
  reference text,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 11: DOCUMENT CENTER
-- ============================================================================
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category doc_category not null default 'other',
  file_url text not null,
  file_type text,
  related_type text,
  related_id uuid,
  uploaded_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- MODULE 13: NOTIFICATION CENTER
-- ============================================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  channel notification_channel not null default 'email',
  type text,
  title text,
  message text,
  status notification_status not null default 'pending',
  scheduled_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- updated_at triggers for all tables with updated_at column
-- ============================================================================
do $$
declare
  t text;
  tables_with_updated_at text[] := array[
    'profiles','clients','candidates','requirements','pipeline',
    'placements','franchises','employees','leads','deals'
  ];
begin
  foreach t in array tables_with_updated_at loop
    execute format('drop trigger if exists %I_set_updated_at on public.%I;', t, t);
    execute format(
      'create trigger %I_set_updated_at before update on public.%I for each row execute function public.set_updated_at();',
      t, t
    );
  end loop;
end $$;

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.client_contacts enable row level security;
alter table public.client_agreements enable row level security;
alter table public.client_followups enable row level security;
alter table public.client_documents enable row level security;
alter table public.candidates enable row level security;
alter table public.requirements enable row level security;
alter table public.pipeline enable row level security;
alter table public.interviews enable row level security;
alter table public.placements enable row level security;
alter table public.staff_attendance enable row level security;
alter table public.invoices enable row level security;
alter table public.franchises enable row level security;
alter table public.franchise_leads enable row level security;
alter table public.franchise_trainings enable row level security;
alter table public.employees enable row level security;
alter table public.employee_attendance enable row level security;
alter table public.employee_leaves enable row level security;
alter table public.payroll enable row level security;
alter table public.leads enable row level security;
alter table public.lead_followups enable row level security;
alter table public.quotations enable row level security;
alter table public.deals enable row level security;
alter table public.sales_payments enable row level security;
alter table public.transactions enable row level security;
alter table public.receipts enable row level security;
alter table public.documents enable row level security;
alter table public.notifications enable row level security;

-- Helper: is current user a staff role (not client)?
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce(
    (select role in ('super_admin','director','hr_manager','recruiter','sales_executive','accountant')
     from public.profiles where id = auth.uid()),
    false
  );
$$;

-- Profiles: users can read/update their own; staff can read all
create policy "profiles_self_read" on public.profiles
  for select using (auth.uid() = id or public.is_staff());
create policy "profiles_self_update" on public.profiles
  for update using (auth.uid() = id or public.is_staff());
create policy "profiles_staff_insert" on public.profiles
  for insert with check (public.is_staff());

-- Generic staff-readable policy applied to all business tables.
-- Clients get read access to their own client-related rows via account_manager / explicit client links.
do $$
declare
  tbl text;
  staff_tables text[] := array[
    'clients','client_contacts','client_agreements','client_followups','client_documents',
    'candidates','requirements','pipeline','interviews',
    'placements','staff_attendance','invoices',
    'franchises','franchise_leads','franchise_trainings',
    'employees','employee_attendance','employee_leaves','payroll',
    'leads','lead_followups','quotations','deals','sales_payments',
    'transactions','receipts','documents','notifications'
  ];
begin
  foreach tbl in array staff_tables loop
    execute format('drop policy if exists staff_all on public.%I;', tbl);
    execute format(
      'create policy staff_all on public.%I for all using (public.is_staff()) with check (public.is_staff());',
      tbl
    );
  end loop;
end $$;

-- Client users: read their own client row and related data
create policy "client_self_read" on public.clients
  for select using (
    auth.uid() in (
      select account_manager_id from public.clients where id = auth.uid()
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'client'
    )
  );

-- ============================================================================
-- DASHBOARD / REPORT VIEWS
-- ============================================================================
create or replace view public.dashboard_stats as
select
  (select count(*) from public.clients) as total_clients,
  (select count(*) from public.requirements where status in ('open','in_progress')) as active_requirements,
  (select count(*) from public.candidates) as candidates_available,
  (select count(*) from public.interviews where scheduled_at::date = current_date) as interviews_today,
  (select count(*) from public.placements where joining_date >= date_trunc('month', now())::date) as placements_this_month,
  (select coalesce(sum(total),0) from public.invoices where status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from public.invoices where status in ('sent','overdue')) as pending_payments;

grant select on public.dashboard_stats to authenticated;
grant select on all tables in schema public to authenticated;
