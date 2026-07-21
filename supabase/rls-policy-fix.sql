-- ============================================================================
-- RLS POLICY FIX
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================================

-- 1. Ensure the super_admin user has a profile with role = 'super_admin'
-- Replace the UUID below with the actual super_admin user ID from
-- Supabase Dashboard → Authentication → Users
-- If you don't know the ID, run: select id, email from auth.users;

-- First, check who the current super_admin is:
-- select id, email from auth.users;

-- Then create/update their profile:
-- (Uncomment and replace the UUID):
-- insert into public.profiles (id, email, full_name, role)
-- values ('REPLACE_WITH_USER_UUID', 'admin@email.com', 'Super Admin', 'super_admin')
-- on conflict (id) do update set role = 'super_admin', is_active = true;

-- 2. Make is_staff() function more robust
-- Uses EXISTS instead of coalesce, and drops the restricted search_path
create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
    and role in ('super_admin','director','hr_manager','recruiter','sales_executive','accountant')
    and is_active = true
  );
$$;

-- 3. Also add a direct super_admin bypass policy as safety net
do $$
declare
  tbl text;
  staff_tables text[] := array[
    'clients','client_contacts','client_agreements','client_followups','client_documents',
    'candidates','requirements','pipeline','interviews',
    'placements','staff_attendance','invoices',
    'franchises','franchise_leads','franchise_trainings',
    'employees','employee_attendance','employee_leaves','payroll',
    'leads','lead_followups','quotations','deals','sales_payments',
    'transactions','receipts','documents','notifications'
  ];
begin
  foreach tbl in array staff_tables loop
    execute format('drop policy if exists super_admin_all on public.%I;', tbl);
    execute format(
      'create policy super_admin_all on public.%I for all using (
        exists (select 1 from public.profiles where id = auth.uid() and role = ''super_admin'' and is_active = true)
      ) with check (
        exists (select 1 from public.profiles where id = auth.uid() and role = ''super_admin'' and is_active = true)
      );',
      tbl
    );
  end loop;
end $$;
