-- YYJCPL CRM - Per-employee weekly off (effective-dated)
-- Additive + idempotent. Safe to run on the existing production database.
--
-- Defaults stay department-based: IT Department = Saturday + Sunday off,
-- all other employees = Sunday only. HR / Owner can set a per-employee
-- weekly off from HRMS -> Settings -> Weekly Off.
--
-- Each row applies from its effective_from date onward, so changing a
-- person's weekly off never rewrites past months / the day register history.
-- No row (or no row with effective_from <= date) means the department
-- default from leave_policy applies.

create table if not exists employee_weekly_off (
  employee_id char(36) not null,
  effective_from date not null,
  off_days varchar(20) not null default '0',
  updated_by char(36) null,
  updated_at datetime not null default current_timestamp on update current_timestamp,
  primary key (employee_id, effective_from),
  key idx_emp_weekly_off_emp (employee_id, effective_from)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;
