-- ============================================================================
-- DOCUMENTS RLS FIX — run in Supabase SQL Editor
-- Allows any authenticated user to insert/update/delete their own documents
-- and read documents they own or that are owned by staff
-- ============================================================================

-- Drop old franchise_owner policy (it's too restrictive)
drop policy if exists "franchise_owner_documents" on public.documents;

-- Generic policy: any authenticated user can insert where uploaded_by = auth.uid()
drop policy if exists "documents_self_insert" on public.documents;
create policy "documents_self_insert" on public.documents
  for insert with check (uploaded_by = auth.uid());

-- Any authenticated user can update/delete their own documents
drop policy if exists "documents_self_update" on public.documents;
create policy "documents_self_update" on public.documents
  for update using (uploaded_by = auth.uid()) with check (uploaded_by = auth.uid());

drop policy if exists "documents_self_delete" on public.documents;
create policy "documents_self_delete" on public.documents
  for delete using (uploaded_by = auth.uid());

-- Any authenticated user can read documents they own OR that were uploaded by staff
drop policy if exists "documents_self_read" on public.documents;
create policy "documents_self_read" on public.documents
  for select using (
    uploaded_by = auth.uid()
    or exists (
      select 1 from public.profiles
      where id = uploaded_by
      and role in ('super_admin','director','hr_manager','recruiter','sales_executive','accountant')
    )
  );
