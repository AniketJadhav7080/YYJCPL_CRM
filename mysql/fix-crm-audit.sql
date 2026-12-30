-- YYJCPL CRM - Catch-up fix for missed previous migrations
-- Additive + idempotent. Safe to run multiple times on the production DB.
--
-- Fixes:
--   1. crm_tasks (and the other CRM Tracker tables) missing ->
--      "CRM Tracker tables are missing on this database".
--      These definitions intentionally have NO foreign key to `clients`:
--      legacy production `clients` may use a different collation, which
--      makes that FK fail and prevents crm_tasks from being created.
--   2. audit_logs.record_id is char(36) but some audit rows use
--      "<employee_id>:<month>" (44 chars) -> "Data too long for column
--      'record_id'". Widened to varchar(255).
--   3. Also ensures the monthly paid leave tables and employee_weekly_off
--      exist if the earlier SQL files were skipped.
--
-- NOTE: the server now also runs this same safety net automatically on
-- startup (server/src/ensure-schema.js), so a restart is usually enough.
-- Running this file manually is still recommended when the DB user has
-- permission (it uses the DB user from your .env).

-- ---------------------------------------------------------------------------
-- 1. CRM Tracker tables
-- ---------------------------------------------------------------------------
create table if not exists crm_tasks (
  id char(36) primary key,
  client_id char(36) not null,
  title text not null,
  description text,
  source_type varchar(50),
  source_detail text,
  stage varchar(50) not null default 'task_lead',
  value decimal(12,2) not null default 0,
  start_date date,
  expected_close_date date,
  closed_at datetime,
  stage_updated_at datetime not null default current_timestamp,
  created_by char(36),
  branch_id char(36),
  department varchar(50),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  key idx_crm_tasks_client (client_id),
  key idx_crm_tasks_stage (stage)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists crm_task_assignees (
  id char(36) primary key,
  task_id char(36) not null,
  employee_id char(36) not null,
  assigned_by char(36),
  assigned_at datetime not null default current_timestamp,
  unique key uq_crm_task_emp (task_id, employee_id),
  key idx_crm_assignee_emp (employee_id),
  constraint fk_crm_assignee_task foreign key (task_id) references crm_tasks(id) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists crm_task_activities (
  id char(36) primary key,
  task_id char(36),
  client_id char(36),
  employee_id char(36),
  actor_user_id char(36),
  activity_type varchar(50) not null default 'note',
  title text,
  notes text,
  occurred_at datetime not null default current_timestamp,
  created_at datetime not null default current_timestamp,
  key idx_crm_act_client (client_id),
  key idx_crm_act_task (task_id),
  key idx_crm_act_emp_date (employee_id, occurred_at),
  key idx_crm_act_date (occurred_at)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists crm_proposals (
  id char(36) primary key,
  client_id char(36) not null,
  task_id char(36),
  proposal_number varchar(100),
  title text not null,
  content longtext,
  amount decimal(12,2) not null default 0,
  file_url text,
  file_name text,
  status varchar(50) not null default 'draft',
  token varchar(64) not null,
  sent_to text,
  sent_at datetime,
  expires_at datetime,
  signed_at datetime,
  signed_by text,
  created_by char(36),
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp,
  unique key uq_crm_proposal_token (token),
  key idx_crm_proposal_client (client_id),
  key idx_crm_proposal_task (task_id)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists crm_work_sessions (
  id char(36) primary key,
  user_id char(36),
  employee_id char(36),
  work_date date not null,
  started_at datetime not null,
  last_seen_at datetime not null,
  key idx_crm_sessions_date (work_date),
  key idx_crm_sessions_emp (employee_id),
  key idx_crm_sessions_user (user_id)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2. Audit log record_id widen
-- ---------------------------------------------------------------------------
create table if not exists audit_logs (
  id char(36) primary key,
  user_id char(36),
  module varchar(60) not null,
  action varchar(60) not null,
  record_id varchar(255),
  old_value longtext,
  new_value longtext,
  reason text,
  created_at datetime not null default current_timestamp,
  key idx_audit_module (module, created_at),
  key idx_audit_user (user_id, created_at)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

alter table audit_logs modify column record_id varchar(255) null;

-- ---------------------------------------------------------------------------
-- 3. Monthly paid leave (if skipped)
-- ---------------------------------------------------------------------------
create table if not exists leave_policy (
  id varchar(20) primary key,
  paid_leave_per_month decimal(5,2) not null default 1,
  it_paid_leave_per_month decimal(5,2) not null default 0,
  standard_weekly_off varchar(20) not null default '0',
  it_weekly_off varchar(20) not null default '0,6',
  updated_by char(36) null,
  updated_at datetime not null default current_timestamp on update current_timestamp
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

insert ignore into leave_policy (id, paid_leave_per_month, it_paid_leave_per_month, standard_weekly_off, it_weekly_off)
values ('default', 1, 0, '0', '0,6');

create table if not exists leave_entitlements (
  id char(36) primary key,
  employee_id char(36) not null,
  period_month char(7) not null,
  paid_days decimal(5,2) not null default 0,
  note varchar(255) null,
  updated_by char(36) null,
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp on update current_timestamp,
  unique key uq_leave_entitlement (employee_id, period_month),
  key idx_leave_ent_month (period_month)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 4. Per-employee weekly off
-- ---------------------------------------------------------------------------
create table if not exists employee_weekly_off (
  employee_id char(36) not null,
  effective_from date not null,
  off_days varchar(20) not null default '0',
  updated_by char(36) null,
  updated_at datetime not null default current_timestamp on update current_timestamp,
  primary key (employee_id, effective_from),
  key idx_emp_weekly_off_emp (employee_id, effective_from)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
