-- APPLIED 22 Dec 2026 (founder OK): 18 rows on 4 cars; the fifth car had been deleted. Adds the key items (founder list, 22 Dec 2026) that cars saved before build 27 lack.
-- Only adds rows; skips any item the car already has.
insert into maintenance_items (car_id, name, interval_km, interval_days, last_done_at_km, last_done_at, source)
select v.* from (values
('2e4d37b1-2f9b-4cc9-9c97-551fb6f6fc72'::uuid, 'Tire pressure & wear check', 10000, 365, 90000, '2026-12-22T14:26:07.692Z'::timestamptz, 'estimated'),
('2e4d37b1-2f9b-4cc9-9c97-551fb6f6fc72'::uuid, 'Battery check', 10000, 365, 90000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('2e4d37b1-2f9b-4cc9-9c97-551fb6f6fc72'::uuid, 'Wiper Blades', null, 365, null, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('2e4d37b1-2f9b-4cc9-9c97-551fb6f6fc72'::uuid, 'Fuel Injector Cleaner', 10000, 365, 90000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('2e4d37b1-2f9b-4cc9-9c97-551fb6f6fc72'::uuid, 'Steering & suspension check', 10000, 365, 90000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('2e4d37b1-2f9b-4cc9-9c97-551fb6f6fc72'::uuid, 'Brake pads & discs check', 10000, 365, 90000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('d0b0656a-da86-4abd-8346-47d54a5f6b58'::uuid, 'Battery check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('d0b0656a-da86-4abd-8346-47d54a5f6b58'::uuid, 'Wiper Blades', null, 365, null, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('d0b0656a-da86-4abd-8346-47d54a5f6b58'::uuid, 'Fuel Injector Cleaner', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('d0b0656a-da86-4abd-8346-47d54a5f6b58'::uuid, 'Steering & suspension check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('d0b0656a-da86-4abd-8346-47d54a5f6b58'::uuid, 'Automatic gearbox fluid', 80000, null, 80000, null::timestamptz, 'estimated'),
('07858998-6f1f-418c-81c3-7b9686fd54cf'::uuid, 'Timing belt or chain check', 60000, null, 0, null::timestamptz, 'estimated'),
('07858998-6f1f-418c-81c3-7b9686fd54cf'::uuid, 'Wiper Blades', null, 365, null, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('8e4e7af6-01e1-4238-92d4-9af0316d303f'::uuid, 'Tire pressure & wear check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('8e4e7af6-01e1-4238-92d4-9af0316d303f'::uuid, 'Battery check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('8e4e7af6-01e1-4238-92d4-9af0316d303f'::uuid, 'Wiper Blades', null, 365, null, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('8e4e7af6-01e1-4238-92d4-9af0316d303f'::uuid, 'Fuel Injector Cleaner', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('8e4e7af6-01e1-4238-92d4-9af0316d303f'::uuid, 'Steering & suspension check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('8e4e7af6-01e1-4238-92d4-9af0316d303f'::uuid, 'Brake pads & discs check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('dc383119-d67b-4821-ae50-27b1eb5b3a66'::uuid, 'Battery check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('dc383119-d67b-4821-ae50-27b1eb5b3a66'::uuid, 'Wiper Blades', null, 365, null, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('dc383119-d67b-4821-ae50-27b1eb5b3a66'::uuid, 'Fuel Injector Cleaner', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated'),
('dc383119-d67b-4821-ae50-27b1eb5b3a66'::uuid, 'Steering & suspension check', 10000, 365, 150000, '2026-12-22T14:26:07.693Z'::timestamptz, 'estimated')
) as v(car_id, name, interval_km, interval_days, last_done_at_km, last_done_at, source)
where exists (select 1 from cars c where c.id = v.car_id)
  and not exists (select 1 from maintenance_items m where m.car_id = v.car_id and lower(m.name) = lower(v.name));
