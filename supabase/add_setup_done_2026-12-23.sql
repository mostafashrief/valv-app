-- APPLIED to production 23 Dec 2026. Two empty columns: what a part counted from BEFORE its first real record.
-- Deleting a mistaken record then puts the reminder back exactly where it was (an overdue part
-- becomes overdue again). Nothing existing is changed; the app works with or without them.
alter table public.maintenance_items add column if not exists setup_done_at_km integer;
alter table public.maintenance_items add column if not exists setup_done_at timestamptz;

-- Lets people delete their own photos, so a deleted record takes its receipt photo with it.
drop policy if exists "users delete own uploads" on storage.objects;
create policy "users delete own uploads" on storage.objects
  for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
