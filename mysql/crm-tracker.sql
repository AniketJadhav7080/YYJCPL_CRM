-- YYJCPL CRM - Sales / CRM Tracker
-- Additive + idempotent. Safe to re-run on an existing database.
-- Run AFTER attendance-advanced.sql and client-changes-docs-roles-leaves.sql.
--
-- Adds:
--   crm_tasks           one row per sales task / project for a client (company)
--   crm_task_assignees  employees working on a task (many per task)
--   crm_task_activities timeline + employee activity report source
--   crm_proposals       proposal letters, email state and the 72-hour public link
--   crm_work_sessions   CRM time heartbeats for the full-day employee report
--
-- It does NOT create a database and does NOT drop or modify existing data.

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
  key idx_crm_tasks_stage (stage),
  constraint fk_crm_task_client foreign key (client_id) references clients(id) on delete cascade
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
  key idx_crm_proposal_task (task_id),
  constraint fk_crm_proposal_client foreign key (client_id) references clients(id) on delete cascade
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
