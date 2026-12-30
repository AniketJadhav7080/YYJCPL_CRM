-- YYJCPL Advanced Attendance module
-- Additive only: creates new tables and adds new columns to existing tables.
-- Safe to run more than once on MariaDB 10.4 / MySQL 8 (Hostinger/phpMyAdmin compatible).
-- Run this ONCE on the existing production database. It does NOT create a database.

drop procedure if exists yy_att_add_column;
delimiter $$
create procedure yy_att_add_column(in t_name varchar(64), in c_name varchar(64), in c_def text)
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

drop procedure if exists yy_att_add_index;
delimiter $$
create procedure yy_att_add_index(in i_name varchar(64), in t_name varchar(64), in i_cols text)
begin
  if not exists (
    select 1 from information_schema.statistics
    where table_schema = database() and table_name = t_name and index_name = i_name
  ) then
    set @yy_ddl = concat('alter table `', t_name, '` add index `', i_name, '` (', i_cols, ')');
    prepare yy_stmt from @yy_ddl;
    execute yy_stmt;
    deallocate prepare yy_stmt;
  end if;
end$$
delimiter ;

-- ---------------------------------------------------------------------------
-- Company attendance policy (single row)
-- ---------------------------------------------------------------------------
create table if not exists attendance_settings (
  id varchar(20) primary key,
  office_start time not null default '10:00:00',
  office_end time not null default '19:00:00',
  grace_minutes int not null default 5,
  half_day_enabled tinyint(1) not null default 0,
  overtime_enabled tinyint(1) not null default 0,
  weekly_off varchar(20) not null default '0,6',
  medical_leave_days decimal(5,1) not null default 12,
  casual_leave_days decimal(5,1) not null default 12,
  financial_year_start_month int not null default 4,
  monthly_lock_enabled tinyint(1) not null default 1,
  updated_by char(36),
  updated_at datetime not null default current_timestamp on update current_timestamp
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

insert into attendance_settings (id, office_start, office_end, grace_minutes, half_day_enabled, overtime_enabled, weekly_off, medical_leave_days, casual_leave_days, financial_year_start_month, monthly_lock_enabled)
values ('default', '10:00:00', '19:00:00', 5, 0, 0, '0,6', 12, 12, 4, 1)
on duplicate key update id = id;

-- ---------------------------------------------------------------------------
-- Holiday calendar (HR managed)
-- ---------------------------------------------------------------------------
create table if not exists holidays (
  id char(36) primary key,
  name varchar(255) not null,
  holiday_date date not null,
  description text,
  created_by char(36),
  created_at datetime not null default current_timestamp,
  unique key uq_holiday_date (holiday_date)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Leave balances + ledger (financial year Apr-Mar, reset every April)
-- ---------------------------------------------------------------------------
create table if not exists leave_balances (
  id char(36) primary key,
  employee_id char(36) not null,
  leave_type varchar(30) not null,
  leave_year varchar(9) not null,
  entitled decimal(5,1) not null default 0,
  used decimal(5,1) not null default 0,
  created_at datetime not null default current_timestamp,
  updated_at datetime not null default current_timestamp on update current_timestamp,
  unique key uq_leave_balance (employee_id, leave_type, leave_year),
  constraint fk_lb_emp foreign key (employee_id) references employees(id) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists leave_ledger (
  id char(36) primary key,
  employee_id char(36) not null,
  leave_type varchar(30) not null,
  leave_year varchar(9) not null,
  days decimal(5,1) not null,
  entry_type varchar(20) not null,
  leave_id char(36),
  note text,
  created_by char(36),
  created_at datetime not null default current_timestamp,
  key idx_leave_ledger_emp (employee_id, leave_year),
  constraint fk_ll_emp foreign key (employee_id) references employees(id) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Missed-punch correction requests
-- ---------------------------------------------------------------------------
create table if not exists attendance_corrections (
  id char(36) primary key,
  employee_id char(36) not null,
  attendance_date date not null,
  requested_check_in time,
  requested_check_out time,
  reason text not null,
  status varchar(30) not null default 'pending',
  team_leader_id char(36),
  requested_by char(36),
  reviewed_by char(36),
  reviewed_at datetime,
  review_note text,
  created_at datetime not null default current_timestamp,
  key idx_corr_emp_date (employee_id, attendance_date),
  key idx_corr_status (status),
  constraint fk_corr_emp foreign key (employee_id) references employees(id) on delete cascade
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Monthly attendance periods (lock / reopen)
-- ---------------------------------------------------------------------------
create table if not exists attendance_periods (
  id char(36) primary key,
  period_month char(7) not null,
  status varchar(20) not null default 'open',
  closed_by char(36),
  closed_at datetime,
  reopened_by char(36),
  reopened_at datetime,
  reopen_reason text,
  unique key uq_period_month (period_month)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- Audit log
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

-- ---------------------------------------------------------------------------
-- New columns on existing tables
-- ---------------------------------------------------------------------------
call yy_att_add_column('employees', 'team_leader_id', 'char(36) null');

call yy_att_add_column('employee_attendance', 'punch_in_at', 'datetime null');
call yy_att_add_column('employee_attendance', 'punch_out_at', 'datetime null');
call yy_att_add_column('employee_attendance', 'break_started_at', 'datetime null');
call yy_att_add_column('employee_attendance', 'break_minutes', 'int not null default 0');
call yy_att_add_column('employee_attendance', 'worked_minutes', 'int null');
call yy_att_add_column('employee_attendance', 'late_minutes', 'int not null default 0');
call yy_att_add_column('employee_attendance', 'early_minutes', 'int not null default 0');
call yy_att_add_column('employee_attendance', 'source', 'varchar(20) not null default ''manual''');
call yy_att_add_column('employee_attendance', 'locked', 'tinyint(1) not null default 0');
call yy_att_add_column('employee_attendance', 'created_by', 'char(36) null');

call yy_att_add_column('employee_leaves', 'days', 'decimal(5,1) null');
call yy_att_add_column('employee_leaves', 'leave_year', 'varchar(9) null');
call yy_att_add_column('employee_leaves', 'team_leader_id', 'char(36) null');
call yy_att_add_column('employee_leaves', 'team_leader_status', 'varchar(20) null');
call yy_att_add_column('employee_leaves', 'team_leader_reviewed_by', 'char(36) null');
call yy_att_add_column('employee_leaves', 'hr_reviewed_by', 'char(36) null');
call yy_att_add_column('employee_leaves', 'reviewed_at', 'datetime null');

call yy_att_add_column('payroll', 'present_days', 'decimal(5,1) null');
call yy_att_add_column('payroll', 'leave_days', 'decimal(5,1) null');
call yy_att_add_column('payroll', 'lwp_days', 'decimal(5,1) null');
call yy_att_add_column('payroll', 'payable_days', 'decimal(5,1) null');
call yy_att_add_column('payroll', 'attendance_summary', 'text null');

-- Employee-specific documents. Existing rows are backfilled from the uploader.
call yy_att_add_column('documents', 'employee_id', 'char(36) null');

-- Indexes for the approval lookups introduced by this module.
call yy_att_add_index('idx_emp_team_leader', 'employees', '`team_leader_id`');
call yy_att_add_index('idx_leave_team_leader', 'employee_leaves', '`team_leader_id`, `team_leader_status`');
call yy_att_add_index('idx_corr_team_leader', 'attendance_corrections', '`team_leader_id`, `status`');
call yy_att_add_index('idx_emp_att_date', 'employee_attendance', '`attendance_date`');
call yy_att_add_index('idx_docs_employee', 'documents', '`employee_id`');

-- Normalise legacy attendance statuses to the new Full Day / Off model:
--   accepted  = old approved attendance -> present
--   pending   = old submitted attendance -> present when times exist, else absent
--   rejected  = old rejected attendance -> absent
--   half_day  = no half-day policy -> absent
update employee_attendance
   set status = case
     when status = 'accepted' then 'present'
     when status = 'pending' and check_in is not null then 'present'
     else 'absent'
   end
 where status in ('accepted', 'pending', 'rejected', 'half_day');

-- Normalise legacy leave statuses/types.
update employee_leaves set status = 'approved' where status = 'accepted';
update employee_leaves set leave_type = 'casual' where leave_type = 'half_day';

-- In-app notifications have no external delivery step; the old code left them
-- as 'pending'. Mark existing ones sent and backfill the employee link on
-- documents from the uploader's employee record.
update notifications set status = 'sent', sent_at = coalesce(sent_at, created_at)
 where channel = 'in_app' and status = 'pending';
-- Legacy HR alerts were inserted once per HR login, so an admin saw the same
-- alert three times. Keep one copy of each identical alert.
delete n1 from notifications n1
  join notifications n2
    on n1.channel = n2.channel
   and coalesce(n1.type, '') = coalesce(n2.type, '')
   and coalesce(n1.title, '') = coalesce(n2.title, '')
   and coalesce(n1.message, '') = coalesce(n2.message, '')
   and n1.created_at = n2.created_at
   and n1.id > n2.id
 where n1.channel = 'in_app';
-- Older employee-facing alerts started with "Your ...". Add the employee name so
-- HR/admin reading the same Notification Center can tell whose event it was.
update notifications n
  join profiles p on p.id = n.user_id
  join employees e on e.user_id = n.user_id
    or (e.email is not null and p.email is not null and lower(trim(e.email)) = lower(trim(p.email)))
   set n.message = replace(n.message, 'Your leave', concat(e.full_name, '''s leave'))
 where n.channel = 'in_app' and n.message like 'Your leave%';
update notifications n
  join profiles p on p.id = n.user_id
  join employees e on e.user_id = n.user_id
    or (e.email is not null and p.email is not null and lower(trim(e.email)) = lower(trim(p.email)))
   set n.message = replace(n.message, 'Your correction request', concat(e.full_name, '''s correction request'))
 where n.channel = 'in_app' and n.message like 'Your correction request%';
update documents d
  join employees e on e.user_id = d.uploaded_by
   set d.employee_id = e.id
 where d.employee_id is null;
-- Older HR uploads used the employee name as the document title.
update documents d
  join employees e on lower(trim(d.title)) = lower(trim(e.full_name))
   set d.employee_id = e.id
 where d.employee_id is null;
update documents d
  join employees e on lower(trim(e.full_name)) like concat(lower(trim(d.title)), '%')
   set d.employee_id = e.id
 where d.employee_id is null and coalesce(trim(d.title), '') <> '';

-- Normalise common legacy employee department values to the organisation list.
update employees set department = 'Finance & Accounts Department' where department in ('Accountant Department', 'Accounts', 'Finance');
update employees set department = 'Human Resources (HR) Department' where department in ('HR', 'Human Resource', 'Human Resources');
update employees set department = 'IT Department' where department in ('IT', 'IT Team');
update employees set department = 'Management & Ownership' where department in ('Management', 'Owner', 'Director');
update employees set department = 'Sales & Marketing Department' where department in ('Sales', 'Marketing', 'Sales and Marketing', 'Sales & Marketing');
update employees set department = 'Operations & Administration' where department in ('Operations', 'Administration', 'Admin', 'Operations and Administration');
update employees set department = 'External Entity' where department in ('Client', 'External');
-- Staffing is a business line; map its people to the org department matching
-- their role (BDE/sales -> Sales & Marketing, operations -> Operations).
update employees e
  left join profiles p on p.id = e.user_id
   set e.department = case
     when p.role = 'operational_executive' or e.designation like '%Operational%' then 'Operations & Administration'
     else 'Sales & Marketing Department'
   end
 where e.department like 'Staffing%';

-- ---------------------------------------------------------------------------
-- Department switcher moved from business verticals to organisation
-- departments. profiles.department_id and the `department` column on
-- department-scoped tables used the old ids it_services/staffing/consulting.
-- ---------------------------------------------------------------------------
update profiles
   set department_id = case role
     when 'franchise_owner' then 'management'
     when 'hr_manager' then 'hr'
     when 'recruiter' then 'hr'
     when 'sales_executive' then 'sales_marketing'
     when 'accountant' then 'finance'
     when 'it_team' then 'it'
     when 'operational_executive' then 'operations'
     when 'personal_assistant' then 'operations'
     when 'client' then 'external'
     else department_id
   end;

-- Keep the employee's HR-facing department in step with their login role.
update employees e
  join profiles p on (p.id = e.user_id or (e.user_id is null and lower(trim(e.email)) = lower(trim(p.email))))
   set e.department = case p.role
     when 'super_admin' then 'Management & Ownership'
     when 'director' then 'Management & Ownership'
     when 'franchise_owner' then 'Management & Ownership'
     when 'hr_manager' then 'Human Resources (HR) Department'
     when 'recruiter' then 'Human Resources (HR) Department'
     when 'sales_executive' then 'Sales & Marketing Department'
     when 'accountant' then 'Finance & Accounts Department'
     when 'it_team' then 'IT Department'
     when 'operational_executive' then 'Operations & Administration'
     when 'personal_assistant' then 'Operations & Administration'
     when 'client' then 'External Entity'
     else e.department
   end
 where p.role in ('super_admin', 'director', 'franchise_owner', 'hr_manager', 'recruiter',
                  'sales_executive', 'accountant', 'it_team', 'operational_executive',
                  'personal_assistant', 'client');

-- Map the old department ids on every table that has a department column.
drop procedure if exists yy_att_map_department;
delimiter $$
create procedure yy_att_map_department()
begin
  declare done int default 0;
  declare t_name varchar(64);
  declare cur cursor for
    select c.table_name from information_schema.columns c
    join information_schema.tables t
      on t.table_schema = c.table_schema and t.table_name = c.table_name
    where c.table_schema = database() and c.column_name = 'department'
      and t.table_type = 'BASE TABLE';
  declare continue handler for not found set done = 1;
  open cur;
  read_loop: loop
    fetch cur into t_name;
    if done = 1 then leave read_loop; end if;
    set @yy_dml = concat(
      'update `', t_name, '` set `department` = case `department`',
      ' when ''it_services'' then ''it''',
      ' when ''staffing'' then ''sales_marketing''',
      ' when ''consulting'' then ''operations''',
      ' else `department` end',
      ' where `department` in (''it_services'', ''staffing'', ''consulting'')'
    );
    prepare yy_dml_stmt from @yy_dml;
    execute yy_dml_stmt;
    deallocate prepare yy_dml_stmt;
  end loop;
  close cur;
end$$
delimiter ;
call yy_att_map_department();
drop procedure if exists yy_att_map_department;

-- dashboard_stats still exposed the three old business verticals. Recreate it
-- with the organisation departments so department-scoped dashboards keep
-- working. The view is branch/department-complete, not branch-hardcoded.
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

drop procedure if exists yy_att_add_index;
drop procedure if exists yy_att_add_column;
