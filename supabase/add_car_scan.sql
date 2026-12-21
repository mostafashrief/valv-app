-- Car licence / VIN scan (21 Dec 2026). Additive only: nothing existing changes.
alter table public.cars add column if not exists vin text;

-- Daily limit for the scan, which works before sign-in. "who" is a salted hash, never an IP.
create table if not exists public.scan_quota (
  day  date not null default current_date,
  who  text not null,
  uses integer not null default 0,
  primary key (day, who)
);
alter table public.scan_quota enable row level security; -- no policies: server only

create or replace function public.use_scan_quota(p_who text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare mine integer; everyone integer;
begin
  delete from scan_quota where day < current_date - 7;
  insert into scan_quota (day, who, uses) values (current_date, p_who, 1)
    on conflict (day, who) do update set uses = scan_quota.uses + 1
    returning uses into mine;
  select coalesce(sum(uses), 0) into everyone from scan_quota where day = current_date;
  return mine <= 15 and everyone <= 500;
end $$;

revoke all on function public.use_scan_quota(text) from public, anon, authenticated;
grant execute on function public.use_scan_quota(text) to service_role;
