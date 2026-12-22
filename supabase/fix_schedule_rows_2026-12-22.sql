-- APPLIED 2026-12-22 with founder OK (33 rows). Corrects intervals in maintenance_schedules (no deletes).
begin;
-- 1) Brake pads: the interval was only written in the notes ("Inspect every 20,000 km")
update maintenance_schedules set name = 'Brake pads & discs check', interval_km = 20000
 where lower(name) = 'brake pads & discs' and notes ilike '%inspect every 20,000%' and interval_km is null and interval_days is null;
-- 2) Suzuki K14B/K15B spark plugs: normal row (45,000 km / 36 months), not the severe one (10,000 km / 8 months)
update maintenance_schedules set interval_km = 45000, interval_days = 1080
 where name ilike 'spark plugs%' and interval_km = 10000 and interval_days = 240 and brand in ('Suzuki', 'Toyota');
-- 3) Tyre pressure on Sonic and Optra 2009-2014: monthly -> with the regular service
update maintenance_schedules set interval_km = 10000, interval_days = 180
 where id in ('91bfe5b5-434d-4ed7-946a-9b42835f1e00', 'c81846c0-00e6-4c62-841b-1f5fd0428390');
commit;
