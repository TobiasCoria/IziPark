-- Add verified coordinates without changing or discarding existing listings.
alter table public.parking_spaces
  add column if not exists latitude double precision,
  add column if not exists longitude double precision,
  add column if not exists available_spaces integer,
  add column if not exists availability_updated_at timestamptz;

alter table public.parking_spaces
  drop constraint if exists parking_spaces_coordinate_pair,
  add constraint parking_spaces_coordinate_pair
    check ((latitude is null) = (longitude is null)),
  drop constraint if exists parking_spaces_latitude_range,
  add constraint parking_spaces_latitude_range
    check (latitude is null or latitude between -90 and 90),
  drop constraint if exists parking_spaces_longitude_range,
  add constraint parking_spaces_longitude_range
    check (longitude is null or longitude between -180 and 180),
  drop constraint if exists parking_spaces_available_spaces_range,
  add constraint parking_spaces_available_spaces_range
    check (available_spaces is null or available_spaces between 0 and capacity),
  drop constraint if exists parking_spaces_availability_report_pair,
  add constraint parking_spaces_availability_report_pair
    check ((available_spaces is null) = (availability_updated_at is null));

grant insert (latitude, longitude) on public.parking_spaces to authenticated;
grant update (latitude, longitude) on public.parking_spaces to authenticated;
grant update (available_spaces, availability_updated_at) on public.parking_spaces to authenticated;

drop policy if exists "Hosts can report approved garage availability" on public.parking_spaces;
create policy "Hosts can report approved garage availability"
  on public.parking_spaces for update to authenticated
  using ((select auth.uid()) = owner_id and status = 'approved')
  with check (
    (select auth.uid()) = owner_id
    and status = 'approved'
    and (available_spaces is null or available_spaces between 0 and capacity)
    and (available_spaces is null) = (availability_updated_at is null)
  );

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
    when availability_updated_at > now() - interval '10 minutes' then 'host_reported'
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
