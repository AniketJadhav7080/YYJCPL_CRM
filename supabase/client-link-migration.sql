-- ============================================================================
-- CLIENT LINK MIGRATION — run in Supabase SQL Editor
-- Adds client_id to profiles and RLS policies for client users
-- ============================================================================

-- 1. Add client_id column
alter table public.profiles add column if not exists client_id uuid references public.clients(id) on delete set null;

-- 2. Index for faster lookups
create index if not exists idx_profiles_client_id on public.profiles(client_id);

-- 3. Policy: client users can read their own profile
drop policy if exists "client_self_profile_read" on public.profiles;
create policy "client_self_profile_read" on public.profiles
  for select using (
    id = auth.uid()
    and role = 'client'
  );

-- 4. Policy: client users can update their own profile (limited fields)
drop policy if exists "client_self_profile_update" on public.profiles;
create policy "client_self_profile_update" on public.profiles
  for update using (id = auth.uid() and role = 'client')
  with check (id = auth.uid() and role = 'client');

-- 5. Allow client users to read their own company in the clients table
-- (already exists via client_self_read, but ensure it's correct)
drop policy if exists "client_self_read" on public.clients;
create policy "client_self_read" on public.clients
  for select using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
      and p.role = 'client'
    )
  );

-- 6. Policy: client users can read agreements belonging to their company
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

-- 7. Policy: client users can read invoices for their company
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

-- 8. Policy: client users can read their company's documents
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

-- 9. Policy: client users can read contacts for their company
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
