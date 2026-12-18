-- Structured fit data for A6. Values stay explicitly user/host-reported until
-- Izipark has a real verification process; unknown dimensions remain NULL.
alter table public.parking_spaces
  add column if not exists max_vehicle_length_cm integer,
  add column if not exists max_vehicle_width_cm integer,
  add column if not exists max_vehicle_height_cm integer;

alter table public.parking_spaces
  drop constraint if exists parking_spaces_max_vehicle_length_range,
  add constraint parking_spaces_max_vehicle_length_range
    check (max_vehicle_length_cm is null or max_vehicle_length_cm between 100 and 1000),
  drop constraint if exists parking_spaces_max_vehicle_width_range,
  add constraint parking_spaces_max_vehicle_width_range
    check (max_vehicle_width_cm is null or max_vehicle_width_cm between 100 and 1000),
  drop constraint if exists parking_spaces_max_vehicle_height_range,
  add constraint parking_spaces_max_vehicle_height_range
    check (max_vehicle_height_cm is null or max_vehicle_height_cm between 100 and 1000);

grant insert (max_vehicle_length_cm, max_vehicle_width_cm, max_vehicle_height_cm)
  on public.parking_spaces to authenticated;
grant update (max_vehicle_length_cm, max_vehicle_width_cm, max_vehicle_height_cm)
  on public.parking_spaces to authenticated;

alter table public.vehicles
  add column if not exists length_cm integer,
  add column if not exists width_cm integer,
  add column if not exists height_cm integer,
  add column if not exists dimensions_source text;

alter table public.vehicles
  drop constraint if exists vehicles_length_cm_range,
  add constraint vehicles_length_cm_range
    check (length_cm is null or length_cm between 100 and 1000),
  drop constraint if exists vehicles_width_cm_range,
  add constraint vehicles_width_cm_range
    check (width_cm is null or width_cm between 100 and 1000),
  drop constraint if exists vehicles_height_cm_range,
  add constraint vehicles_height_cm_range
    check (height_cm is null or height_cm between 100 and 1000),
  drop constraint if exists vehicles_dimensions_source_consistent,
  add constraint vehicles_dimensions_source_consistent check (
    ((length_cm is null and width_cm is null and height_cm is null) and dimensions_source is null)
    or
    ((length_cm is not null or width_cm is not null or height_cm is not null)
      and dimensions_source = 'user_reported')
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
  availability_updated_at,
  max_vehicle_length_cm,
  max_vehicle_width_cm,
  max_vehicle_height_cm,
  case
    when max_vehicle_length_cm is not null
      or max_vehicle_width_cm is not null
      or max_vehicle_height_cm is not null
      then 'host_reported'
    else 'unverified'
  end::text as dimensions_source
from public.parking_spaces
where status = 'approved';

revoke all on public.copilot_parking_catalog from public;
grant select on public.copilot_parking_catalog to anon, authenticated;
