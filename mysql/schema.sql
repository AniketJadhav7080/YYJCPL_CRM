-- ============================================================================
-- YYJCPL CRM - MySQL Schema (for XAMPP MariaDB / Hostinger MySQL)
-- Run: source mysql/schema.sql  (or import via phpMyAdmin)
-- ============================================================================

create table if not exists profiles (
  id char(36) primary key,
  full_name text,
  email varchar(255) not null unique,
  password_hash varchar(255) not null,
  role varchar(50) not null default 'recruiter',
  phone text,
  avatar_url text,
  client_id char(36),
  branch_id char(36),
  department_id varchar(50),
  is_active tinyint(1) not null default 1,
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp
);

create table if not exists clients (
  id char(36) primary key,
  company_name text not null,
  industry text,
  website text,
  gst_number text,
  address text,
  city text,
  state text,
  country text default 'India',
  status varchar(50) not null default 'active',
  services text,
  coordinator_name text,
  coordinator_contact text,
  assigned_person text,
  account_manager_id char(36),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp
);

create table if not exists client_contacts (
  id char(36) primary key,
  client_id char(36) not null,
  name text not null,
  designation text,
  email text,
  phone text,
  is_primary tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp,
  constraint fk_cc_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists client_agreements (
  id char(36) primary key,
  client_id char(36) not null,
  agreement_type text,
  start_date date,
  end_date date,
  value decimal(12,2),
  document_url text,
  status varchar(50) not null default 'open',
  created_at datetime not null default current_timestamp,
  constraint fk_ca_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists client_followups (
  id char(36) primary key,
  client_id char(36) not null,
  followup_date datetime not null default current_timestamp,
  notes text,
  next_followup_date datetime,
  done_by char(36),
  created_at datetime not null default current_timestamp,
  constraint fk_cf_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists client_documents (
  id char(36) primary key,
  client_id char(36) not null,
  file_name text not null,
  file_url text not null,
  file_type text,
  uploaded_by char(36),
  created_at datetime not null default current_timestamp,
  constraint fk_cd_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists client_staffing (
  id char(36) primary key,
  client_id char(36) not null,
  candidate_name text not null,
  job_profile text,
  job_location text,
  interview_date date,
  resume_screening varchar(50) not null default 'pending',
  interview varchar(50) not null default 'pending',
  offer_letter varchar(50) not null default 'pending',
  joining_letter varchar(50) not null default 'pending',
  salary_credited varchar(50) not null default 'pending',
  branch_id char(36),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  constraint fk_cs_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists candidates (
  id char(36) primary key,
  full_name text not null,
  email text,
  phone text,
  skills json,
  experience_years decimal(4,1),
  current_location text,
  preferred_location text,
  current_ctc decimal(12,2),
  expected_ctc decimal(12,2),
  notice_period text,
  resume_url text,
  status varchar(50) not null default 'available',
  source text,
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp
);

create table if not exists requirements (
  id char(36) primary key,
  client_id char(36) not null,
  title text not null,
  description text,
  job_role text,
  skills_required json,
  experience_min decimal(4,1),
  experience_max decimal(4,1),
  salary_min decimal(12,2),
  salary_max decimal(12,2),
  location text,
  vacancy_count int not null default 1,
  priority varchar(50) not null default 'medium',
  deadline date,
  ticket_no varchar(100),
  services text,
  additional_service text,
  opening_date date,
  assigned_person text,
  assigned_recruiter_id char(36),
  status varchar(50) not null default 'open',
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  constraint fk_req_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists pipeline (
  id char(36) primary key,
  requirement_id char(36) not null,
  candidate_id char(36) not null,
  stage varchar(50) not null default 'applied',
  applied_date datetime not null default current_timestamp,
  stage_updated_at datetime not null default current_timestamp,
  notes text,
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  unique key uq_pipeline (requirement_id, candidate_id),
  constraint fk_pipe_req foreign key (requirement_id) references requirements(id) on delete cascade,
  constraint fk_pipe_cand foreign key (candidate_id) references candidates(id) on delete cascade
);

create table if not exists interviews (
  id char(36) primary key,
  pipeline_id char(36) not null,
  scheduled_at datetime not null,
  interview_type text,
  round_number int not null default 1,
  interviewer_id char(36),
  meeting_link text,
  feedback text,
  result varchar(50) not null default 'pending',
  created_at datetime not null default current_timestamp,
  constraint fk_int_pipe foreign key (pipeline_id) references pipeline(id) on delete cascade
);

create table if not exists placements (
  id char(36) primary key,
  candidate_id char(36) not null,
  client_id char(36) not null,
  requirement_id char(36),
  designation text,
  joining_date date,
  contract_start date,
  contract_end date,
  monthly_salary decimal(12,2),
  billing_rate decimal(12,2),
  status varchar(50) not null default 'active',
  replaced_by char(36),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  constraint fk_plc_cand foreign key (candidate_id) references candidates(id) on delete restrict,
  constraint fk_plc_client foreign key (client_id) references clients(id) on delete restrict
);

create table if not exists staff_attendance (
  id char(36) primary key,
  placement_id char(36) not null,
  attendance_date date not null,
  status varchar(50) not null default 'present',
  check_in time,
  check_out time,
  created_at datetime not null default current_timestamp,
  unique key uq_staff_att (placement_id, attendance_date),
  constraint fk_satt_plc foreign key (placement_id) references placements(id) on delete cascade
);

create table if not exists invoices (
  id char(36) primary key,
  client_id char(36) not null,
  placement_id char(36),
  invoice_number varchar(255) not null unique,
  invoice_date date not null default (current_date),
  due_date date,
  amount decimal(12,2) not null default 0,
  tax_amount decimal(12,2) not null default 0,
  total decimal(12,2) not null default 0,
  status varchar(50) not null default 'draft',
  items json,
  created_at datetime not null default current_timestamp,
  constraint fk_inv_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists franchises (
  id char(36) primary key,
  franchise_name text not null,
  owner_name text,
  owner_user_id char(36),
  email text,
  phone text,
  city text,
  state text,
  commission_rate decimal(5,2) not null default 0,
  agreement_start date,
  agreement_end date,
  status varchar(50) not null default 'active',
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp
);

create table if not exists franchise_leads (
  id char(36) primary key,
  franchise_id char(36) not null,
  lead_name text not null,
  contact text,
  requirement_id char(36),
  status varchar(50) not null default 'new',
  commission_amount decimal(12,2) not null default 0,
  created_at datetime not null default current_timestamp,
  constraint fk_fl_fran foreign key (franchise_id) references franchises(id) on delete cascade
);

create table if not exists franchise_trainings (
  id char(36) primary key,
  franchise_id char(36) not null,
  training_name text not null,
  description text,
  scheduled_date datetime,
  completed tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp,
  constraint fk_ft_fran foreign key (franchise_id) references franchises(id) on delete cascade
);

create table if not exists employees (
  id char(36) primary key,
  user_id char(36),
  employee_code varchar(255) unique,
  full_name text not null,
  email text,
  photo_url varchar(255),
  phone text,
  department text,
  designation text,
  joining_date date,
  monthly_salary decimal(12,2),
  status varchar(50) not null default 'active',
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp
);

create table if not exists employee_attendance (
  id char(36) primary key,
  employee_id char(36) not null,
  attendance_date date not null,
  status varchar(50) not null default 'pending',
  check_in time,
  check_out time,
  remark text,
  approved_by char(36),
  created_at datetime not null default current_timestamp,
  unique key uq_emp_att (employee_id, attendance_date),
  constraint fk_eatt_emp foreign key (employee_id) references employees(id) on delete cascade
);

create table if not exists employee_leaves (
  id char(36) primary key,
  employee_id char(36) not null,
  leave_type text not null,
  from_date date not null,
  to_date date not null,
  reason text,
  status varchar(50) not null default 'pending',
  approved_by char(36),
  created_at datetime not null default current_timestamp,
  constraint fk_elv_emp foreign key (employee_id) references employees(id) on delete cascade
);

create table if not exists payroll (
  id char(36) primary key,
  employee_id char(36) not null,
  month int not null,
  year int not null,
  basic decimal(12,2) not null default 0,
  allowances decimal(12,2) not null default 0,
  deductions decimal(12,2) not null default 0,
  net_salary decimal(12,2) not null default 0,
  status varchar(50) not null default 'generated',
  generated_at datetime not null default current_timestamp,
  unique key uq_payroll (employee_id, month, year),
  constraint fk_pay_emp foreign key (employee_id) references employees(id) on delete cascade
);

create table if not exists leads (
  id char(36) primary key,
  lead_name text not null,
  company text,
  email text,
  phone text,
  source text,
  status varchar(50) not null default 'new',
  assigned_to char(36),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp
);

create table if not exists lead_followups (
  id char(36) primary key,
  lead_id char(36) not null,
  followup_date datetime not null default current_timestamp,
  notes text,
  next_followup_date datetime,
  done_by char(36),
  created_at datetime not null default current_timestamp,
  constraint fk_lf_lead foreign key (lead_id) references leads(id) on delete cascade
);

create table if not exists quotations (
  id char(36) primary key,
  lead_id char(36),
  client_id char(36),
  quote_number varchar(255) not null unique,
  quote_date date not null default (current_date),
  amount decimal(12,2) not null default 0,
  status varchar(50) not null default 'draft',
  items json,
  created_at datetime not null default current_timestamp
);

create table if not exists deals (
  id char(36) primary key,
  lead_id char(36),
  title text not null,
  value decimal(12,2) not null default 0,
  stage varchar(50) not null default 'prospecting',
  expected_close_date date,
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp
);

create table if not exists sales_payments (
  id char(36) primary key,
  deal_id char(36),
  client_id char(36),
  amount decimal(12,2) not null default 0,
  payment_date date not null default (current_date),
  method text,
  status varchar(50) not null default 'pending',
  created_at datetime not null default current_timestamp
);

create table if not exists transactions (
  id char(36) primary key,
  type varchar(50) not null,
  category text,
  description text,
  amount decimal(12,2) not null default 0,
  transaction_date date not null default (current_date),
  reference text,
  invoice_id char(36),
  created_by char(36),
  created_at datetime not null default current_timestamp
);

create table if not exists receipts (
  id char(36) primary key,
  invoice_id char(36),
  client_id char(36),
  amount decimal(12,2) not null default 0,
  receipt_date date not null default (current_date),
  method text,
  reference text,
  created_at datetime not null default current_timestamp
);

create table if not exists documents (
  id char(36) primary key,
  title text not null,
  category varchar(50) not null default 'other',
  file_url text not null,
  file_type text,
  related_type text,
  related_id char(36),
  uploaded_by char(36),
  employee_id char(36),
  created_at datetime not null default current_timestamp
);

create table if not exists notifications (
  id char(36) primary key,
  user_id char(36),
  channel varchar(50) not null default 'email',
  type text,
  title text,
  message text,
  status varchar(50) not null default 'pending',
  scheduled_at datetime,
  sent_at datetime,
  created_at datetime not null default current_timestamp
);

-- ============================================================================
-- updated_at triggers (MySQL 8 compatible)
-- ============================================================================
drop trigger if exists trg_profiles_upd;
create trigger trg_profiles_upd before update on profiles
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_clients_upd;
create trigger trg_clients_upd before update on clients
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_candidates_upd;
create trigger trg_candidates_upd before update on candidates
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_requirements_upd;
create trigger trg_requirements_upd before update on requirements
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_pipeline_upd;
create trigger trg_pipeline_upd before update on pipeline
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_placements_upd;
create trigger trg_placements_upd before update on placements
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_franchises_upd;
create trigger trg_franchises_upd before update on franchises
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_employees_upd;
create trigger trg_employees_upd before update on employees
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_leads_upd;
create trigger trg_leads_upd before update on leads
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_deals_upd;
create trigger trg_deals_upd before update on deals
  for each row set new.updated_at = current_timestamp;

-- ============================================================================
-- Branches + Departments (also in branches-departments.sql; kept here for
-- fresh installs). Idempotent: safe to run twice on MySQL 8 and MariaDB.
-- NOTE: plain "ADD COLUMN IF NOT EXISTS" is MariaDB-only, so the helper
-- procedures below are used instead.
-- ============================================================================

create table if not exists branches (
  id char(36) primary key,
  name varchar(100) not null unique,
  address text,
  is_main tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp
);

insert ignore into branches (id, name, is_main) values
  ('a1000000-0000-4000-8000-000000000001', 'Jaipur', 1),
  ('a1000000-0000-4000-8000-000000000002', 'Allahabad', 0),
  ('a1000000-0000-4000-8000-000000000003', 'Kanpur', 0),
  ('a1000000-0000-4000-8000-000000000004', 'Gujarat', 0),
  ('a1000000-0000-4000-8000-000000000005', 'Delhi', 0);

drop procedure if exists yy_add_column;
delimiter $$
create procedure yy_add_column(in t_name varchar(64), in c_name varchar(64), in c_def text)
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = database() and table_name = t_name and column_name = c_name
  ) then
    set @yy_ddl = concat('alter table `', t_name, '` add column `', c_name, '` ', c_def);
    prepare yy_stmt from @yy_ddl;
    execute yy_stmt;
    deallocate prepare yy_stmt;
  end if;
end$$
delimiter ;

drop procedure if exists yy_add_index;
delimiter $$
create procedure yy_add_index(in i_name varchar(64), in t_name varchar(64), in i_cols text)
begin
  if not exists (
    select 1 from information_schema.statistics
    where table_schema = database() and table_name = t_name and index_name = i_name
  ) then
    set @yy_ddl = concat('create index `', i_name, '` on `', t_name, '` (', i_cols, ')');
    prepare yy_stmt from @yy_ddl;
    execute yy_stmt;
    deallocate prepare yy_stmt;
  end if;
end$$
delimiter ;

call yy_add_column('branches', 'address', 'text');
call yy_add_column('profiles', 'branch_id', 'char(36)');

call yy_add_column('clients', 'branch_id', 'char(36)');
call yy_add_column('clients', 'department', 'varchar(50)');
call yy_add_column('clients', 'services', 'text');
call yy_add_column('clients', 'coordinator_name', 'text');
call yy_add_column('clients', 'coordinator_contact', 'text');
call yy_add_column('clients', 'assigned_person', 'text');
call yy_add_column('client_contacts', 'branch_id', 'char(36)');
call yy_add_column('client_contacts', 'department', 'varchar(50)');
call yy_add_column('client_agreements', 'branch_id', 'char(36)');
call yy_add_column('client_agreements', 'department', 'varchar(50)');
call yy_add_column('client_followups', 'branch_id', 'char(36)');
call yy_add_column('client_followups', 'department', 'varchar(50)');
call yy_add_column('client_documents', 'branch_id', 'char(36)');
call yy_add_column('client_documents', 'department', 'varchar(50)');
call yy_add_column('client_staffing', 'branch_id', 'char(36)');
call yy_add_column('candidates', 'branch_id', 'char(36)');
call yy_add_column('candidates', 'department', 'varchar(50)');
call yy_add_column('requirements', 'branch_id', 'char(36)');
call yy_add_column('requirements', 'department', 'varchar(50)');
call yy_add_column('requirements', 'ticket_no', 'varchar(100)');
call yy_add_column('requirements', 'services', 'text');
call yy_add_column('requirements', 'additional_service', 'text');
call yy_add_column('requirements', 'opening_date', 'date');
call yy_add_column('requirements', 'assigned_person', 'text');
call yy_add_column('pipeline', 'branch_id', 'char(36)');
call yy_add_column('pipeline', 'department', 'varchar(50)');
call yy_add_column('interviews', 'branch_id', 'char(36)');
call yy_add_column('interviews', 'department', 'varchar(50)');
call yy_add_column('placements', 'branch_id', 'char(36)');
call yy_add_column('placements', 'department', 'varchar(50)');
call yy_add_column('staff_attendance', 'branch_id', 'char(36)');
call yy_add_column('invoices', 'branch_id', 'char(36)');
call yy_add_column('invoices', 'department', 'varchar(50)');
call yy_add_column('franchises', 'branch_id', 'char(36)');
call yy_add_column('franchise_leads', 'branch_id', 'char(36)');
call yy_add_column('franchise_leads', 'department', 'varchar(50)');
call yy_add_column('franchise_trainings', 'branch_id', 'char(36)');
call yy_add_column('franchise_trainings', 'department', 'varchar(50)');
call yy_add_column('employees', 'branch_id', 'char(36)');
call yy_add_column('employee_attendance', 'branch_id', 'char(36)');
call yy_add_column('employee_leaves', 'branch_id', 'char(36)');
call yy_add_column('payroll', 'branch_id', 'char(36)');
call yy_add_column('leads', 'branch_id', 'char(36)');
call yy_add_column('leads', 'department', 'varchar(50)');
call yy_add_column('lead_followups', 'branch_id', 'char(36)');
call yy_add_column('lead_followups', 'department', 'varchar(50)');
call yy_add_column('quotations', 'branch_id', 'char(36)');
call yy_add_column('quotations', 'department', 'varchar(50)');
call yy_add_column('deals', 'branch_id', 'char(36)');
call yy_add_column('deals', 'department', 'varchar(50)');
call yy_add_column('sales_payments', 'branch_id', 'char(36)');
call yy_add_column('sales_payments', 'department', 'varchar(50)');
call yy_add_column('transactions', 'branch_id', 'char(36)');
call yy_add_column('transactions', 'department', 'varchar(50)');
call yy_add_column('receipts', 'branch_id', 'char(36)');
call yy_add_column('receipts', 'department', 'varchar(50)');
call yy_add_column('documents', 'branch_id', 'char(36)');
call yy_add_column('documents', 'department', 'varchar(50)');
call yy_add_column('notifications', 'branch_id', 'char(36)');

call yy_add_index('idx_profiles_branch', 'profiles', '`branch_id`');
call yy_add_index('idx_clients_branch', 'clients', '`branch_id`, `department`');
call yy_add_index('idx_candidates_branch', 'candidates', '`branch_id`, `department`');
call yy_add_index('idx_requirements_branch', 'requirements', '`branch_id`, `department`');
call yy_add_index('idx_pipeline_branch', 'pipeline', '`branch_id`, `department`');
call yy_add_index('idx_employees_branch', 'employees', '`branch_id`');
call yy_add_index('idx_invoices_branch', 'invoices', '`branch_id`, `department`');
call yy_add_index('idx_emp_att_status_date', 'employee_attendance', '`status`, `attendance_date`');
call yy_add_index('idx_emp_att_emp_date', 'employee_attendance', '`employee_id`, `attendance_date`');
call yy_add_index('idx_emp_leave_status', 'employee_leaves', '`status`, `from_date`, `to_date`');
call yy_add_index('idx_emp_leave_emp', 'employee_leaves', '`employee_id`');
call yy_add_index('idx_placements_joining', 'placements', '`joining_date`');
call yy_add_index('idx_placements_status', 'placements', '`status`');
call yy_add_index('idx_interviews_sched', 'interviews', '`scheduled_at`');
call yy_add_index('idx_invoices_status', 'invoices', '`status`');
call yy_add_index('idx_invoices_client', 'invoices', '`client_id`');
call yy_add_index('idx_receipts_date', 'receipts', '`receipt_date`');
call yy_add_index('idx_txn_type', 'transactions', '`type`');
call yy_add_index('idx_followup_next', 'lead_followups', '`next_followup_date`');
call yy_add_index('idx_deals_stage', 'deals', '`stage`');
call yy_add_index('idx_req_status', 'requirements', '`status`');
call yy_add_index('idx_docs_uploader', 'documents', '`uploaded_by`');
call yy_add_index('idx_staff_att_date', 'staff_attendance', '`attendance_date`');

drop procedure if exists yy_add_column;
drop procedure if exists yy_add_index;
create or replace view dashboard_stats as
select
  'a1000000-0000-4000-8000-000000000001' as branch_id,
  'it_services' as department,
  (select count(*) from clients where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000001') as total_clients,
  (select count(*) from requirements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000001') as candidates_available,
  (select count(*) from interviews where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000001' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000001' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000001' as branch_id,
  'staffing' as department,
  (select count(*) from clients where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000001') as total_clients,
  (select count(*) from requirements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000001') as candidates_available,
  (select count(*) from interviews where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000001' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000001' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000001' as branch_id,
  'consulting' as department,
  (select count(*) from clients where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000001') as total_clients,
  (select count(*) from requirements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000001') as candidates_available,
  (select count(*) from interviews where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000001' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000001' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000001' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000002' as branch_id,
  'it_services' as department,
  (select count(*) from clients where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000002') as total_clients,
  (select count(*) from requirements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000002') as candidates_available,
  (select count(*) from interviews where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000002' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000002' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000002' as branch_id,
  'staffing' as department,
  (select count(*) from clients where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000002') as total_clients,
  (select count(*) from requirements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000002') as candidates_available,
  (select count(*) from interviews where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000002' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000002' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000002' as branch_id,
  'consulting' as department,
  (select count(*) from clients where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000002') as total_clients,
  (select count(*) from requirements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000002') as candidates_available,
  (select count(*) from interviews where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000002' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000002' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000002' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000003' as branch_id,
  'it_services' as department,
  (select count(*) from clients where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000003') as total_clients,
  (select count(*) from requirements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000003') as candidates_available,
  (select count(*) from interviews where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000003' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000003' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000003' as branch_id,
  'staffing' as department,
  (select count(*) from clients where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000003') as total_clients,
  (select count(*) from requirements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000003') as candidates_available,
  (select count(*) from interviews where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000003' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000003' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000003' as branch_id,
  'consulting' as department,
  (select count(*) from clients where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000003') as total_clients,
  (select count(*) from requirements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000003') as candidates_available,
  (select count(*) from interviews where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000003' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000003' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000003' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000004' as branch_id,
  'it_services' as department,
  (select count(*) from clients where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000004') as total_clients,
  (select count(*) from requirements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000004') as candidates_available,
  (select count(*) from interviews where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000004' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000004' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000004' as branch_id,
  'staffing' as department,
  (select count(*) from clients where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000004') as total_clients,
  (select count(*) from requirements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000004') as candidates_available,
  (select count(*) from interviews where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000004' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000004' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000004' as branch_id,
  'consulting' as department,
  (select count(*) from clients where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000004') as total_clients,
  (select count(*) from requirements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000004') as candidates_available,
  (select count(*) from interviews where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000004' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000004' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000004' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000005' as branch_id,
  'it_services' as department,
  (select count(*) from clients where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000005') as total_clients,
  (select count(*) from requirements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000005') as candidates_available,
  (select count(*) from interviews where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000005' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000005' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000005' as branch_id,
  'staffing' as department,
  (select count(*) from clients where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000005') as total_clients,
  (select count(*) from requirements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000005') as candidates_available,
  (select count(*) from interviews where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000005' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000005' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status in ('sent','overdue')) as pending_payments
union all
select
  'a1000000-0000-4000-8000-000000000005' as branch_id,
  'consulting' as department,
  (select count(*) from clients where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000005') as total_clients,
  (select count(*) from requirements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000005') as candidates_available,
  (select count(*) from interviews where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000005' and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000005' and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and branch_id = 'a1000000-0000-4000-8000-000000000005' and status in ('sent','overdue')) as pending_payments
union all
select
  '' as branch_id,
  'it_services' as department,
  (select count(*) from clients where department = 'it_services' and 1=1) as total_clients,
  (select count(*) from requirements where department = 'it_services' and 1=1 and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'it_services' and 1=1) as candidates_available,
  (select count(*) from interviews where department = 'it_services' and 1=1 and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'it_services' and 1=1 and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and 1=1 and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'it_services' and 1=1 and status in ('sent','overdue')) as pending_payments
union all
select
  '' as branch_id,
  'staffing' as department,
  (select count(*) from clients where department = 'staffing' and 1=1) as total_clients,
  (select count(*) from requirements where department = 'staffing' and 1=1 and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'staffing' and 1=1) as candidates_available,
  (select count(*) from interviews where department = 'staffing' and 1=1 and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'staffing' and 1=1 and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and 1=1 and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'staffing' and 1=1 and status in ('sent','overdue')) as pending_payments
union all
select
  '' as branch_id,
  'consulting' as department,
  (select count(*) from clients where department = 'consulting' and 1=1) as total_clients,
  (select count(*) from requirements where department = 'consulting' and 1=1 and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where department = 'consulting' and 1=1) as candidates_available,
  (select count(*) from interviews where department = 'consulting' and 1=1 and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where department = 'consulting' and 1=1 and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and 1=1 and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where department = 'consulting' and 1=1 and status in ('sent','overdue')) as pending_payments
union all
select
  '' as branch_id,
  '' as department,
  (select count(*) from clients where 1=1 and 1=1) as total_clients,
  (select count(*) from requirements where 1=1 and 1=1 and status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates where 1=1 and 1=1) as candidates_available,
  (select count(*) from interviews where 1=1 and 1=1 and date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where 1=1 and 1=1 and joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where 1=1 and 1=1 and status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where 1=1 and 1=1 and status in ('sent','overdue')) as pending_payments;

-- ============================================================================
-- Vendor Portal: Students, Staff, Change Requests
-- ============================================================================

create table if not exists students (
  id char(36) primary key,
  client_id char(36) not null,
  full_name text not null,
  email text,
  phone text,
  course text,
  status varchar(50) not null default 'active',
  photo_url varchar(255),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  constraint fk_students_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists staff (
  id char(36) primary key,
  client_id char(36) not null,
  full_name text not null,
  email text,
  phone text,
  department text,
  designation text,
  status varchar(50) not null default 'active',
  photo_url varchar(255),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  constraint fk_staff_client foreign key (client_id) references clients(id) on delete cascade
);

create table if not exists change_requests (
  id char(36) primary key,
  client_id char(36) not null,
  table_name varchar(50) not null,
  record_id char(36) not null,
  field varchar(50) not null,
  current_value text,
  requested_value text,
  note text,
  status varchar(50) not null default 'pending',
  created_at datetime not null default current_timestamp,
  resolved_at datetime,
  constraint fk_cr_client foreign key (client_id) references clients(id) on delete cascade
);

drop trigger if exists trg_students_upd;
create trigger trg_students_upd before update on students
  for each row set new.updated_at = current_timestamp;
drop trigger if exists trg_staff_upd;
create trigger trg_staff_upd before update on staff
  for each row set new.updated_at = current_timestamp;

-- ============================================================================
-- Dynamic dashboard_stats: replaces the static branch-hardcoded view above.
-- Covers whatever branches exist (no code change needed for new branches).
-- ============================================================================
create or replace view dashboard_stats as
select
  b.id as branch_id,
  d.department as department,
  (select count(*) from clients c where c.department = d.department and c.branch_id = b.id) as total_clients,
  (select count(*) from requirements r where r.department = d.department and r.branch_id = b.id and r.status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates c where c.department = d.department and c.branch_id = b.id) as candidates_available,
  (select count(*) from interviews i where i.department = d.department and i.branch_id = b.id and date(i.scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements p where p.department = d.department and p.branch_id = b.id and p.joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(i.total),0) from invoices i where i.department = d.department and i.branch_id = b.id and i.status = 'paid') as revenue_total,
  (select coalesce(sum(i.total),0) from invoices i where i.department = d.department and i.branch_id = b.id and i.status in ('sent','overdue')) as pending_payments
from branches b
cross join (select 'management' as department union all select 'hr' union all select 'sales_marketing' union all select 'finance' union all select 'it' union all select 'operations' union all select 'external') d
union all
select
  '' as branch_id,
  d.department as department,
  (select count(*) from clients c where c.department = d.department) as total_clients,
  (select count(*) from requirements r where r.department = d.department and r.status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates c where c.department = d.department) as candidates_available,
  (select count(*) from interviews i where i.department = d.department and date(i.scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements p where p.department = d.department and p.joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(i.total),0) from invoices i where i.department = d.department and i.status = 'paid') as revenue_total,
  (select coalesce(sum(i.total),0) from invoices i where i.department = d.department and i.status in ('sent','overdue')) as pending_payments
from (select 'management' as department union all select 'hr' union all select 'sales_marketing' union all select 'finance' union all select 'it' union all select 'operations' union all select 'external') d
union all
select
  '' as branch_id,
  '' as department,
  (select count(*) from clients) as total_clients,
  (select count(*) from requirements where status in ('open','in_progress')) as active_requirements,
  (select count(*) from candidates) as candidates_available,
  (select count(*) from interviews where date(scheduled_at) = current_date) as interviews_today,
  (select count(*) from placements where joining_date >= date_format(current_date, '%Y-%m-01')) as placements_this_month,
  (select coalesce(sum(total),0) from invoices where status = 'paid') as revenue_total,
  (select coalesce(sum(total),0) from invoices where status in ('sent','overdue')) as pending_payments;
