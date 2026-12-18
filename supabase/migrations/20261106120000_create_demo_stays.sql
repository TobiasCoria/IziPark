create table if not exists public.demo_bookings (
  booking_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  space_id text not null check (space_id = 'demo-riomio-01'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  quote jsonb not null,
  extensions jsonb not null default '[]'::jsonb,
  status text not null default 'confirmed'
    check (status in ('confirmed', 'completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint demo_bookings_interval_valid check (ends_at > starts_at),
  constraint demo_bookings_completion_pair check (
    (status = 'completed') = (completed_at is not null)
  )
);

create index if not exists demo_bookings_user_interval_idx
  on public.demo_bookings (user_id, starts_at, ends_at)
  where status = 'confirmed';

alter table public.demo_bookings enable row level security;

create policy "Users can read their own demo stays"
  on public.demo_bookings for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.demo_bookings to authenticated;

create or replace function public.register_demo_booking(
  p_booking_id uuid,
  p_space_id text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_quote jsonb
)
returns public.demo_bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.demo_bookings;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;
  if p_booking_id is null
    or p_space_id is distinct from 'demo-riomio-01'
    or p_starts_at is null
    or p_ends_at is null
    or p_quote is null
    or p_quote->>'simulated' is distinct from 'true'
    or p_quote->>'spaceId' is distinct from p_space_id
    or (p_quote->>'startsAt')::timestamptz is distinct from p_starts_at
    or (p_quote->>'endsAt')::timestamptz is distinct from p_ends_at then
    raise exception 'invalid demo booking input' using errcode = '22023';
  end if;

  insert into public.demo_bookings (
    booking_id, user_id, space_id, starts_at, ends_at, quote
  ) values (
    p_booking_id, auth.uid(), p_space_id, p_starts_at, p_ends_at, p_quote
  )
  returning * into v_booking;
  return v_booking;
end;
$$;

create or replace function public.complete_demo_booking(
  p_booking_id uuid
)
returns public.demo_bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.demo_bookings;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  update public.demo_bookings
  set status = 'completed',
      completed_at = coalesce(completed_at, now()),
      updated_at = now()
  where booking_id = p_booking_id
    and user_id = auth.uid()
  returning * into v_booking;

  if not found then
    raise exception 'demo booking not found' using errcode = 'P0002';
  end if;
  return v_booking;
end;
$$;

create or replace function public.extend_demo_booking(
  p_booking_id uuid,
  p_expected_ends_at timestamptz,
  p_new_ends_at timestamptz,
  p_extension_quote jsonb
)
returns public.demo_bookings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.demo_bookings;
begin
  if auth.uid() is null then
    raise exception 'authentication required' using errcode = '42501';
  end if;

  select * into v_booking
  from public.demo_bookings
  where booking_id = p_booking_id
    and user_id = auth.uid()
  for update;

  if not found then
    raise exception 'demo booking not found' using errcode = 'P0002';
  end if;
  if v_booking.status <> 'confirmed'
    or v_booking.starts_at > now()
    or v_booking.ends_at <= now() then
    raise exception 'demo stay is not active' using errcode = '22023';
  end if;
  if p_expected_ends_at is null
    or p_new_ends_at is null
    or p_extension_quote is null
    or v_booking.ends_at <> p_expected_ends_at
    or p_new_ends_at <= v_booking.ends_at
    or p_new_ends_at - v_booking.starts_at > interval '7 days'
    or p_extension_quote->>'simulated' is distinct from 'true'
    or p_extension_quote->>'spaceId' is distinct from v_booking.space_id
    or (p_extension_quote->>'startsAt')::timestamptz is distinct from v_booking.ends_at
    or (p_extension_quote->>'endsAt')::timestamptz is distinct from p_new_ends_at then
    raise exception 'extension quote changed or is invalid' using errcode = '22023';
  end if;

  update public.demo_bookings
  set ends_at = p_new_ends_at,
      extensions = extensions || jsonb_build_array(p_extension_quote),
      updated_at = now()
  where booking_id = p_booking_id
    and user_id = auth.uid()
  returning * into v_booking;
  return v_booking;
end;
$$;

revoke all on function public.register_demo_booking(uuid, text, timestamptz, timestamptz, jsonb) from public;
revoke all on function public.complete_demo_booking(uuid) from public;
revoke all on function public.extend_demo_booking(uuid, timestamptz, timestamptz, jsonb) from public;
grant execute on function public.register_demo_booking(uuid, text, timestamptz, timestamptz, jsonb) to authenticated;
grant execute on function public.complete_demo_booking(uuid) to authenticated;
grant execute on function public.extend_demo_booking(uuid, timestamptz, timestamptz, jsonb) to authenticated;
