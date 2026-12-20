-- Applied to production 2026-12-20.
-- The old policy let anyone with the public key list every uploaded photo.
-- Now a signed-in user can list only their own folders: <uid>/... and booklets/<uid>/...
-- The bucket itself is still public: an exact link still opens a photo.
begin;
drop policy if exists "receipts are public" on storage.objects;
drop policy if exists "users read own uploads" on storage.objects;
create policy "users read own uploads" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'receipts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or ((storage.foldername(name))[1] = 'booklets'
          and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );
commit;
