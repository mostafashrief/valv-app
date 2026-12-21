-- 10 models (131 rows) were imported with a broken dash or dot in the name, so the app could not
-- find their schedule. Renames them to the spelling the app uses. Nothing is deleted.
update public.maintenance_schedules
set model = replace(replace(model, '‚Äì', '–'), '¬∑', '·')
where model like '%‚Äì%' or model like '%¬∑%';
