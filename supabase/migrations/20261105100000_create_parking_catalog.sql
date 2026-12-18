create table if not exists public.parking_spaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  garage_name text not null check (char_length(btrim(garage_name)) between 1 and 120),
  address text not null check (char_length(btrim(address)) between 1 and 240),
  locality text not null check (char_length(btrim(locality)) between 1 and 120),
  reference_destination_id text not null check (char_length(btrim(reference_destination_id)) between 1 and 100),
  destination_distance_meters integer not null check (destination_distance_meters between 0 and 100000),
  garage_type text not null check (garage_type in ('private', 'traditional')),
  covered text not null check (covered in ('covered', 'open')),
  capacity integer not null check (capacity between 1 and 10000),
  schedule text not null default '',
  hourly_rate_ars integer check (hourly_rate_ars is null or hourly_rate_ars >= 0),
  weekly_rate_ars integer check (weekly_rate_ars is null or weekly_rate_ars >= 0),
  access_rules text not null default '',
  restrictions text not null default '',
  description text not null default '',
  status text not null default 'in_review'
    check (status in ('draft', 'in_review', 'changes_requested', 'approved', 'paused', 'archived')),
  listing_mode text not null default 'informational'
    check (listing_mode in ('reservable', 'informational')),
  reviewed_by uuid references auth.users (id) on delete restrict,
  reviewed_at timestamptz,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint parking_spaces_review_identity_pair
    check ((reviewed_by is null) = (reviewed_at is null)),
  constraint parking_spaces_approval_has_reviewer
    check (status <> 'approved' or (reviewed_by is not null and reviewed_at is not null))
);

create index if not exists parking_spaces_owner_updated_idx
  on public.parking_spaces (owner_id, updated_at desc);

create index if not exists parking_spaces_catalog_idx
  on public.parking_spaces (status, locality, reference_destination_id)
  where status = 'approved';

alter table public.parking_spaces enable row level security;

create policy "Hosts can read their own parking spaces"
  on public.parking_spaces for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Hosts can submit parking spaces for review"
  on public.parking_spaces for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and status in ('draft', 'in_review')
  );

create policy "Hosts can edit their own unapproved parking spaces"
  on public.parking_spaces for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check (
    (select auth.uid()) = owner_id
    and status in ('draft', 'in_review', 'changes_requested', 'paused', 'archived')
  );

create policy "Hosts can remove their own unapproved parking spaces"
  on public.parking_spaces for delete to authenticated
  using (
    (select auth.uid()) = owner_id
    and status in ('draft', 'in_review', 'changes_requested', 'archived')
  );

grant select on public.parking_spaces to authenticated;
grant insert (
  owner_id, garage_name, address, locality, reference_destination_id,
  destination_distance_meters, garage_type, covered, capacity, schedule,
  hourly_rate_ars, weekly_rate_ars, access_rules, restrictions, description,
  status, listing_mode
) on public.parking_spaces to authenticated;
grant update (
  garage_name, address, locality, reference_destination_id,
  destination_distance_meters, garage_type, covered, capacity, schedule,
  hourly_rate_ars, weekly_rate_ars, access_rules, restrictions, description,
  status, listing_mode, updated_at
) on public.parking_spaces to authenticated;
grant delete on public.parking_spaces to authenticated;

-- Public Copilot surface: only manually approved listings and no owner identity.
-- Price and availability remain explicitly unverified; host declarations are not
-- represented as operational confirmation.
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
  'unverified'::text as availability_status,
  'host_reported'::text as pricing_verification,
  updated_at
from public.parking_spaces
where status = 'approved';

revoke all on public.copilot_parking_catalog from public;
grant select on public.copilot_parking_catalog to anon, authenticated;
