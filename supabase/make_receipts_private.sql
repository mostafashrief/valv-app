-- NOT APPLIED YET. Run only once the build with lib/photos.ts is on testers' phones:
-- older builds (23 and below) use permanent links, so their photos and scans stop working.
-- Undo: update storage.buckets set public = true where id = 'receipts';
begin;
-- 1. Permanent links stop opening. Only temporary links made for the owner work.
update storage.buckets set public = false where id = 'receipts';

-- 2. Signed-in users can only upload into their own folders.
drop policy if exists "user can upload receipts" on storage.objects;
drop policy if exists "users upload to own folders" on storage.objects;
create policy "users upload to own folders" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or ((storage.foldername(name))[1] = 'booklets'
          and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );
commit;
