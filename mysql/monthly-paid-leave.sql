-- YYJCPL CRM - Monthly Paid Leave policy
-- Additive + idempotent. Run this ONCE on the existing production database
-- AFTER attendance-advanced.sql. It does NOT alter existing tables and does
-- NOT drop existing data.
--
-- What this changes (in application logic):
--   * The old "12 Medical + 12 Casual per financial year" entitlement is
--     replaced by a month-wise "Paid Leave" entitlement.
--   * Defaults: other employees = 1 paid leave per month, IT team = 0 paid
--     leaves per month. HR/Owner can override any employee for any month from
--     HRMS -> Settings.
--   * IT team gets flexible timing and Saturday + Sunday off; all other
--     employees get Sunday off only.
--   * Monthly paid balances are stored in the existing leave_balances table
--     using leave_type = 'paid' and leave_year = 'YYYY-MM'; unused days lapse
--     at month end.

-- ---------------------------------------------------------------------------
-- 1. Company leave / week-off policy (single row)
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

-- ---------------------------------------------------------------------------
-- 2. Per-employee, per-month paid leave overrides set by HR / Owner.
--    No row for an employee+month means the department default from
--    leave_policy applies. Employee profile shows the resolved value.
-- ---------------------------------------------------------------------------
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
