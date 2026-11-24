-- ============================================================================
-- YYJCPL CRM - Branches + Departments migration
-- Run AFTER mysql/schema.sql. Idempotent: safe to run twice on
-- MySQL 8 and MariaDB (uses helper procedures, not MariaDB-only syntax).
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

-- Dynamic dashboard_stats: same definition as mysql/schema.sql (kept in sync).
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
