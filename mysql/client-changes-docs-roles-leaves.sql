-- YYJCPL CRM - client changes #2
-- Additive + idempotent. Run this ONCE on the existing production database
-- AFTER attendance-advanced.sql and client-requirement-fields.sql.
-- It does NOT create a database and does NOT drop existing tables/data.
--
-- What it adds:
--   1. HR/Owner-managed roles ............ custom_roles
--   2. HR/Owner-managed departments ...... org_departments
--   3. Custom role label on accounts ..... profiles.role_label
--   4. Document categories/types ......... document_categories, document_types
--   5. Branch + type on documents ........ documents.branch_id, documents.document_type

-- ---------------------------------------------------------------------------
-- Idempotent column helper (self-contained; does not depend on other scripts)
-- ---------------------------------------------------------------------------
drop procedure if exists yy_cc_add_column;
delimiter $$
create procedure yy_cc_add_column(in t_name varchar(64), in c_name varchar(64), in c_def text)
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

drop procedure if exists yy_cc_add_index;
delimiter $$
create procedure yy_cc_add_index(in i_name varchar(64), in t_name varchar(64), in i_cols text)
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
-- 1. Custom roles. HR/Owner pick a label + a base role; permissions come from
--    the base role, so a new role works immediately without a code change.
-- ---------------------------------------------------------------------------
create table if not exists custom_roles (
  id varchar(64) primary key,
  label varchar(120) not null,
  base_role varchar(50) not null,
  created_at datetime not null default current_timestamp,
  unique key uq_custom_role_label (label)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2. Extra organisation departments managed by HR/Owner. Seeded with the
--    departments that already exist in the application.
-- ---------------------------------------------------------------------------
create table if not exists org_departments (
  id varchar(64) primary key,
  label varchar(150) not null,
  created_at datetime not null default current_timestamp,
  unique key uq_org_dept_label (label)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

insert ignore into org_departments (id, label) values
  ('management', 'Management & Ownership'),
  ('hr', 'Human Resources (HR) Department'),
  ('sales_marketing', 'Sales & Marketing Department'),
  ('finance', 'Finance & Accounts Department'),
  ('it', 'IT Department'),
  ('operations', 'Operations & Administration'),
  ('external', 'External Entity');

-- ---------------------------------------------------------------------------
-- 3. Display label for a custom role on the account (permissions still use
--    profiles.role = base role).
-- ---------------------------------------------------------------------------
call yy_cc_add_column('profiles', 'role_label', 'varchar(120) null');

-- ---------------------------------------------------------------------------
-- 4. Document categories + types. A category targets employees or branches;
--    document types belong to a category (Aadhaar Card, PAN Card, ...).
-- ---------------------------------------------------------------------------
create table if not exists document_categories (
  id varchar(64) primary key,
  name varchar(150) not null,
  target_type varchar(20) not null default 'employee',
  is_system tinyint(1) not null default 0,
  created_at datetime not null default current_timestamp,
  unique key uq_doc_cat_name (name)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

create table if not exists document_types (
  id varchar(64) primary key,
  category_id varchar(64) not null,
  name varchar(150) not null,
  created_at datetime not null default current_timestamp,
  unique key uq_doc_type (category_id, name),
  key idx_doc_type_category (category_id)
) engine=InnoDB default charset=utf8mb4 collate=utf8mb4_unicode_ci;

insert ignore into document_categories (id, name, target_type, is_system) values
  ('employee', 'Employee', 'employee', 1),
  ('branch', 'Branch', 'branch', 1);

insert ignore into document_types (id, category_id, name) values
  ('employee-aadhaar', 'employee', 'Aadhaar Card'),
  ('employee-pan', 'employee', 'PAN Card'),
  ('employee-passport', 'employee', 'Passport'),
  ('employee-driving-license', 'employee', 'Driving License'),
  ('employee-bank-passbook', 'employee', 'Bank Passbook'),
  ('employee-resume', 'employee', 'Resume'),
  ('employee-education', 'employee', 'Educational Certificate'),
  ('employee-offer-letter', 'employee', 'Offer Letter'),
  ('employee-appointment-letter', 'employee', 'Appointment Letter'),
  ('branch-gst', 'branch', 'GST Certificate'),
  ('branch-shop-license', 'branch', 'Shop & Establishment License'),
  ('branch-rent', 'branch', 'Rent Agreement'),
  ('branch-electricity', 'branch', 'Electricity Bill'),
  ('branch-pan', 'branch', 'PAN Card'),
  ('branch-incorporation', 'branch', 'Incorporation Certificate');

-- ---------------------------------------------------------------------------
-- 5. Documents: link a document to a document type and (for branch documents)
--    to a branch. employee_id already exists from attendance-advanced.sql.
-- ---------------------------------------------------------------------------
call yy_cc_add_column('documents', 'document_type', 'varchar(150) null');
call yy_cc_add_column('documents', 'branch_id', 'char(36) null');

call yy_cc_add_index('idx_docs_branch', 'documents', '`branch_id`');
call yy_cc_add_index('idx_docs_type', 'documents', '`document_type`');

drop procedure if exists yy_cc_add_column;
drop procedure if exists yy_cc_add_index;
