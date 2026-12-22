-- Toyota and MG: 173 rows hold MONTHS in interval_days (their own notes say "every 2 years" next
-- to 24). Turns 12/24/36/48/60 months into days. Safe to run twice: no real row uses those values.
update public.maintenance_schedules
set interval_days = case interval_days when 12 then 365 when 24 then 730 when 36 then 1095 when 48 then 1460 when 60 then 1825 end
where brand in ('Toyota', 'MG') and interval_days in (12, 24, 36, 48, 60);
