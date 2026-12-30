import { query } from "./db.js";

// Idempotent schema safety net run on server start.
// Production deploys have repeatedly missed running the additive SQL files
// (crm_tasks missing -> CRM Tracker broken, audit_logs.record_id too short ->
// "Data too long for column 'record_id'"). Every statement here is
// "create table if not exists" / a widening ALTER, never a drop, so it is
// safe to run on every boot and on an already-migrated database.
//
// NOTE: crm_tasks / crm_proposals intentionally have no foreign key to the
// existing `clients` table. On production the legacy `clients` table may use
// a different collation, which makes that FK fail and leaves crm_tasks
// uncreated. App logic already cleans up related rows.
const TABLES = [
  `create table if not exists crm_tasks (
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
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
  `create table if not exists crm_task_assignees (
    id char(36) primary key,
    task_id char(36) not null,
    employee_id char(36) not null,
    assigned_by char(36),
    assigned_at datetime not null default current_timestamp,
    unique key uq_crm_task_emp (task_id, employee_id),
    key idx_crm_assignee_emp (employee_id),
    constraint fk_crm_assignee_task foreign key (task_id) references crm_tasks(id) on delete cascade
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
  `create table if not exists crm_task_activities (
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
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
  `create table if not exists crm_proposals (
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
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
  `create table if not exists crm_work_sessions (
    id char(36) primary key,
    user_id char(36),
    employee_id char(36),
    work_date date not null,
    started_at datetime not null,
    last_seen_at datetime not null,
    key idx_crm_sessions_date (work_date),
    key idx_crm_sessions_emp (employee_id),
    key idx_crm_sessions_user (user_id)
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
  `create table if not exists employee_weekly_off (
    employee_id char(36) not null,
    effective_from date not null,
    off_days varchar(20) not null default '0',
    updated_by char(36) null,
    updated_at datetime not null default current_timestamp on update current_timestamp,
    primary key (employee_id, effective_from),
    key idx_emp_weekly_off_emp (employee_id, effective_from)
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
  `create table if not exists leave_policy (
    id varchar(20) primary key,
    paid_leave_per_month decimal(5,2) not null default 1,
    it_paid_leave_per_month decimal(5,2) not null default 0,
    standard_weekly_off varchar(20) not null default '0',
    it_weekly_off varchar(20) not null default '0,6',
    updated_by char(36) null,
    updated_at datetime not null default current_timestamp on update current_timestamp
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
  `insert ignore into leave_policy (id, paid_leave_per_month, it_paid_leave_per_month, standard_weekly_off, it_weekly_off)
   values ('default', 1, 0, '0', '0,6')`,
  `create table if not exists leave_entitlements (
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
  ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`,
];

export async function ensureSchema() {
  for (const ddl of TABLES) {
    try {
      await query(ddl);
    } catch (e) {
      console.error("[schema ensure]", e?.code || "", e?.message || e);
    }
  }
  // audit_logs.record_id was char(36), but some audit records use
  // "<employee_id>:<month>" (44 chars). Widen it once.
  try {
    const cols = await query(
      "select data_type as dt, character_maximum_length as len from information_schema.columns where table_schema = database() and table_name = 'audit_logs' and column_name = 'record_id' limit 1"
    );
    if (!cols.length) {
      await query(`create table if not exists audit_logs (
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
      ) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci`);
    } else if (String(cols[0].dt).toLowerCase() !== "varchar" || Number(cols[0].len || 0) < 255) {
      await query("alter table audit_logs modify column record_id varchar(255) null");
    }
  } catch (e) {
    console.error("[schema ensure audit_logs]", e?.code || "", e?.message || e);
  }
}
