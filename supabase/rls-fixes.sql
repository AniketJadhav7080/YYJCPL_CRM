-- ============================================================================
-- RLS FIXES — run in Supabase SQL Editor
-- ============================================================================

-- 1. Fix client_self_read: a client should see their own company row.
-- Old policy was comparing wrong column. Drop and recreate.
drop policy if exists "client_self_read" on public.clients;

create policy "client_self_read" on public.clients
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and p.role = 'client'
    )
  );

-- 2. Add franchise_owner specific policies.
-- Franchise owners are NOT staff (staff = super_admin/director/hr/recruiter/sales/accountant).
-- They need access only to their own franchise data.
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

-- Franchise owners: can CRUD their own franchise row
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

-- Franchise owners: can CRUD leads that belong to their franchise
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

-- Franchise owners: can CRUD training records for their franchise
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

-- Franchise owners: can CRUD their own documents
drop policy if exists "franchise_owner_documents" on public.documents;
create policy "franchise_owner_documents" on public.documents
  for all using (
    auth.uid() = uploaded_by
    and public.is_franchise_owner()
  )
  with check (
    auth.uid() = uploaded_by
    and public.is_franchise_owner()
  );

-- Franchise owners: can read notifications addressed to them
drop policy if exists "franchise_owner_notifications" on public.notifications;
create policy "franchise_owner_notifications" on public.notifications
  for select using (
    user_id = auth.uid()
    and public.is_franchise_owner()
  );

-- 3. Add delete policy for profiles (staff can delete)
drop policy if exists "profiles_staff_delete" on public.profiles;
create policy "profiles_staff_delete" on public.profiles
  for delete using (public.is_staff());
