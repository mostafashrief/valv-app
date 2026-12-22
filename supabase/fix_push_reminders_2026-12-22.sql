-- Reminders: remember what was last sent (so the same push isn't repeated every day), and give the
-- daily job 60 seconds instead of 5 (it timed out). The job's key is reused, never printed.
alter table public.profiles add column if not exists last_push_at timestamptz;
alter table public.profiles add column if not exists last_push_key text;

select cron.alter_job(
  jobid,
  command := regexp_replace(command, '\)\s+AS request_id', ', timeout_milliseconds := 60000) AS request_id')
)
from cron.job
where jobname = 'daily-maintenance-push' and command not like '%timeout_milliseconds%';
