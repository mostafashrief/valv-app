-- APPLIED 22 Dec 2026 (founder OK). Where a service was done. Only adds an empty column; older app builds ignore it.
alter table public.service_logs add column if not exists workshop text;
notify pgrst, 'reload schema';
