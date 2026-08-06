-- ============================================================================
-- YYJCPL CRM - Branches + Departments migration
-- ============================================================================

create table if not exists branches (
  id char(36) primary key,
  name varchar(100) not null unique,
  is_main tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp
);

insert ignore into branches (id, name, is_main) values
  ('a1000000-0000-4000-8000-000000000001', 'Jaipur', 1),
  ('a1000000-0000-4000-8000-000000000002', 'Allahabad', 0),
  ('a1000000-0000-4000-8000-000000000003', 'Kanpur', 0),
  ('a1000000-0000-4000-8000-000000000004', 'Gujarat', 0),
  ('a1000000-0000-4000-8000-000000000005', 'Delhi', 0);

alter table profiles add column if not exists branch_id char(36);

alter table clients add column if not exists branch_id char(36);
alter table clients add column if not exists department varchar(50);
alter table client_contacts add column if not exists branch_id char(36);
alter table client_agreements add column if not exists branch_id char(36);
alter table client_followups add column if not exists branch_id char(36);
alter table client_documents add column if not exists branch_id char(36);
alter table candidates add column if not exists branch_id char(36);
alter table candidates add column if not exists department varchar(50);
alter table requirements add column if not exists branch_id char(36);
alter table requirements add column if not exists department varchar(50);
alter table pipeline add column if not exists branch_id char(36);
alter table pipeline add column if not exists department varchar(50);
alter table interviews add column if not exists branch_id char(36);
alter table placements add column if not exists branch_id char(36);
alter table placements add column if not exists department varchar(50);
alter table staff_attendance add column if not exists branch_id char(36);
alter table invoices add column if not exists branch_id char(36);
alter table invoices add column if not exists department varchar(50);
alter table franchises add column if not exists branch_id char(36);
alter table franchise_leads add column if not exists branch_id char(36);
alter table franchise_trainings add column if not exists branch_id char(36);
alter table employees add column if not exists branch_id char(36);
alter table employee_attendance add column if not exists branch_id char(36);
alter table employee_leaves add column if not exists branch_id char(36);
alter table payroll add column if not exists branch_id char(36);
alter table leads add column if not exists branch_id char(36);
alter table leads add column if not exists department varchar(50);
alter table lead_followups add column if not exists branch_id char(36);
alter table quotations add column if not exists branch_id char(36);
alter table quotations add column if not exists department varchar(50);
alter table deals add column if not exists branch_id char(36);
alter table deals add column if not exists department varchar(50);
alter table sales_payments add column if not exists branch_id char(36);
alter table transactions add column if not exists branch_id char(36);
alter table receipts add column if not exists branch_id char(36);
alter table documents add column if not exists branch_id char(36);
alter table documents add column if not exists department varchar(50);
alter table notifications add column if not exists branch_id char(36);

create index if not exists idx_profiles_branch on profiles (branch_id);
create index if not exists idx_clients_branch on clients (branch_id, department);
create index if not exists idx_candidates_branch on candidates (branch_id, department);
create index if not exists idx_requirements_branch on requirements (branch_id, department);
create index if not exists idx_pipeline_branch on pipeline (branch_id, department);
create index if not exists idx_employees_branch on employees (branch_id);
create index if not exists idx_invoices_branch on invoices (branch_id, department);

alter table client_contacts add column if not exists department varchar(50);
alter table client_agreements add column if not exists department varchar(50);
alter table client_followups add column if not exists department varchar(50);
alter table client_documents add column if not exists department varchar(50);
alter table interviews add column if not exists department varchar(50);
alter table lead_followups add column if not exists department varchar(50);
alter table franchise_leads add column if not exists department varchar(50);
alter table franchise_trainings add column if not exists department varchar(50);
alter table sales_payments add column if not exists department varchar(50);
alter table transactions add column if not exists department varchar(50);
alter table receipts add column if not exists department varchar(50);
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
