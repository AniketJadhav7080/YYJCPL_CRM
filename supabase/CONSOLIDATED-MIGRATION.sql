-- ============================================================================
-- YYJCPL CRM — Consolidated SQL Migration
-- Run ALL blocks in order. Each block is idempotent (safe to re-run).
-- ============================================================================

-- =============================================
-- BLOCK 1: Core schema (from schema.sql)
-- =============================================
-- Run supabase/schema.sql first (creates all tables, enums, initial RLS)

-- =============================================
-- BLOCK 2: RLS policy fixes (from rls-policy-fix.sql)
-- =============================================

-- Make is_staff() function robust — checks is_active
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

-- Super admin bypass policies (safety net)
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

-- =============================================
-- BLOCK 3: Franchise RLS fix + delete policy (from rls-fixes.sql)
-- =============================================

-- Fix client_self_read: a client should see their own company row
drop policy if exists "client_self_read" on public.clients;
create policy "client_self_read" on public.clients
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and p.role = 'client'
    )
  );

-- Franchise owner helper function
create or replace function public.is_franchise_owner()
returns boolean
language sql
stable
security definer set search_path = public
as $$
  select coalesce(
    (select role = 'franchise_owner' from public.profiles where id = auth.uid()),
    false
  );
$$;

-- Franchise owners: CRUD their own franchise row (uses owner_user_id)
drop policy if exists "franchise_owner_self" on public.franchises;
create policy "franchise_owner_self" on public.franchises
  for all using (
    auth.uid() = owner_user_id
    and public.is_franchise_owner()
  )
  with check (
    auth.uid() = owner_user_id
    and public.is_franchise_owner()
  );

-- Franchise owners: CRUD leads for their franchise
drop policy if exists "franchise_owner_leads" on public.franchise_leads;
create policy "franchise_owner_leads" on public.franchise_leads
  for all using (
    exists (
      select 1 from public.franchises f
      where f.id = franchise_leads.franchise_id
      and f.owner_user_id = auth.uid()
    )
    and public.is_franchise_owner()
  )
  with check (
    exists (
      select 1 from public.franchises f
      where f.id = franchise_leads.franchise_id
      and f.owner_user_id = auth.uid()
    )
    and public.is_franchise_owner()
  );

-- Franchise owners: CRUD training records for their franchise
drop policy if exists "franchise_owner_trainings" on public.franchise_trainings;
create policy "franchise_owner_trainings" on public.franchise_trainings
  for all using (
    exists (
      select 1 from public.franchises f
      where f.id = franchise_trainings.franchise_id
      and f.owner_user_id = auth.uid()
    )
    and public.is_franchise_owner()
  )
  with check (
    exists (
      select 1 from public.franchises f
      where f.id = franchise_trainings.franchise_id
      and f.owner_user_id = auth.uid()
    )
    and public.is_franchise_owner()
  );

-- Delete policy for profiles (staff can delete)
drop policy if exists "profiles_staff_delete" on public.profiles;
create policy "profiles_staff_delete" on public.profiles
  for delete using (public.is_staff());

-- =============================================
-- BLOCK 4: Client link migration (from client-link-migration.sql)
-- =============================================

alter table public.profiles add column if not exists client_id uuid references public.clients(id) on delete set null;
create index if not exists idx_profiles_client_id on public.profiles(client_id);

drop policy if exists "client_self_profile_read" on public.profiles;
create policy "client_self_profile_read" on public.profiles
  for select using (id = auth.uid() and role = 'client');

drop policy if exists "client_self_profile_update" on public.profiles;
create policy "client_self_profile_update" on public.profiles
  for update using (id = auth.uid() and role = 'client')
  with check (id = auth.uid() and role = 'client');

drop policy if exists "client_agreements_read" on public.client_agreements;
create policy "client_agreements_read" on public.client_agreements
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and p.role = 'client'
      and p.client_id = client_agreements.client_id
    )
  );

drop policy if exists "client_invoices_read" on public.invoices;
create policy "client_invoices_read" on public.invoices
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and p.role = 'client'
      and p.client_id = invoices.client_id
    )
  );

drop policy if exists "client_documents_read" on public.client_documents;
create policy "client_documents_read" on public.client_documents
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and p.role = 'client'
      and p.client_id = client_documents.client_id
    )
  );

drop policy if exists "client_contacts_read" on public.client_contacts;
create policy "client_contacts_read" on public.client_contacts
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and p.role = 'client'
      and p.client_id = client_contacts.client_id
    )
  );

-- =============================================
-- BLOCK 5: Storage RLS policies
-- =============================================

-- Allow authenticated users to upload files to documents bucket
drop policy if exists "documents_upload_authenticated" on storage.objects;
create policy "documents_upload_authenticated" on storage.objects
  for insert with check (
    bucket_id = 'documents' and auth.role() = 'authenticated'
  );

drop policy if exists "documents_read_authenticated" on storage.objects;
create policy "documents_read_authenticated" on storage.objects
  for select using (
    bucket_id = 'documents' and auth.role() = 'authenticated'
  );

drop policy if exists "documents_delete_own" on storage.objects;
create policy "documents_delete_own" on storage.objects
  for delete using (
    bucket_id = 'documents' and auth.uid() = owner
  );

-- =============================================
-- BLOCK 6: Documents table self-service policies
-- =============================================

drop policy if exists "franchise_owner_documents" on public.documents;
drop policy if exists "documents_self_insert" on public.documents;
drop policy if exists "documents_self_update" on public.documents;
drop policy if exists "documents_self_delete" on public.documents;
drop policy if exists "documents_self_read" on public.documents;

create policy "documents_self_insert" on public.documents
  for insert with check (uploaded_by = auth.uid());

create policy "documents_self_update" on public.documents
  for update using (uploaded_by = auth.uid()) with check (uploaded_by = auth.uid());

create policy "documents_self_delete" on public.documents
  for delete using (uploaded_by = auth.uid());

create policy "documents_self_read" on public.documents
  for select using (
    uploaded_by = auth.uid()
    or exists (
      select 1 from public.profiles
      where id = uploaded_by
      and role in ('super_admin','director','hr_manager','recruiter','sales_executive','accountant')
    )
  );
