-- Make the server/database clock the source of report freshness. A host may
-- submit a count, but cannot choose a future timestamp to keep it looking live.
revoke update (available_spaces, availability_updated_at)
  on public.parking_spaces from authenticated;

create or replace function public.report_host_parking_availability(
  target_space_id uuid,
  reported_available_spaces integer
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  report_time timestamptz := clock_timestamp();
  updated_report_time timestamptz;
begin
  if (select auth.uid()) is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if target_space_id is null or reported_available_spaces is null then
    raise exception 'invalid availability report' using errcode = '22023';
  end if;

  update public.parking_spaces
  set available_spaces = reported_available_spaces,
      availability_updated_at = report_time,
      updated_at = report_time
  where id = target_space_id
    and owner_id = (select auth.uid())
    and status = 'approved'
    and reported_available_spaces between 0 and capacity
  returning availability_updated_at into updated_report_time;

  if not found then
    raise exception 'approved garage not found or reported count exceeds capacity'
      using errcode = '22023';
  end if;
  return updated_report_time;
end;
$$;

revoke all on function public.report_host_parking_availability(uuid, integer)
  from public;
grant execute on function public.report_host_parking_availability(uuid, integer)
  to authenticated;

create or replace view public.copilot_parking_catalog
with (security_barrier = true)
as
select
  id,
  garage_name,
  address,
  locality,
  reference_destination_id,
  destination_distance_meters,
  garage_type,
  covered,
  capacity,
  schedule,
  hourly_rate_ars,
  weekly_rate_ars,
  access_rules,
  restrictions,
  description,
  listing_mode,
  'host_submission'::text as source,
  'approved_for_publication'::text as publication_verification,
  case
    when availability_updated_at <= now()
      and availability_updated_at > now() - interval '10 minutes'
      then 'host_reported'
    else 'unverified'
  end::text as availability_status,
  'host_reported'::text as pricing_verification,
  updated_at,
  latitude,
  longitude,
  available_spaces,
  availability_updated_at
from public.parking_spaces
where status = 'approved';

revoke all on public.copilot_parking_catalog from public;
grant select on public.copilot_parking_catalog to anon, authenticated;
