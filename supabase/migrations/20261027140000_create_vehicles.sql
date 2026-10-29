create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  plate text not null check (plate = upper(plate) and plate ~ '^[A-Z0-9]{5,12}$'),
  make text not null check (char_length(btrim(make)) between 1 and 80),
  model text not null check (char_length(btrim(model)) between 1 and 80),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicles_owner_plate_unique unique (owner_id, plate)
);

create index if not exists vehicles_owner_created_idx
  on public.vehicles (owner_id, created_at, id);

create unique index if not exists vehicles_one_default_per_owner
  on public.vehicles (owner_id)
  where is_default;

alter table public.vehicles enable row level security;

create policy "Users can read their own vehicles"
  on public.vehicles for select to authenticated
  using ((select auth.uid()) = owner_id);

create policy "Users can create their own vehicles"
  on public.vehicles for insert to authenticated
  with check ((select auth.uid()) = owner_id);

create policy "Users can update their own vehicles"
  on public.vehicles for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "Users can delete their own vehicles"
  on public.vehicles for delete to authenticated
  using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.vehicles to authenticated;

create or replace function public.set_default_vehicle(target_vehicle_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.vehicles
  set is_default = false,
      updated_at = now()
  where owner_id = (select auth.uid())
    and is_default;

  update public.vehicles
  set is_default = true,
      updated_at = now()
  where id = target_vehicle_id
    and owner_id = (select auth.uid());

  if not found then
    raise exception 'Vehicle not found or not owned by the current user';
  end if;
end;
$$;

create or replace function public.delete_vehicle(target_vehicle_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  removed_default boolean;
begin
  delete from public.vehicles
  where id = target_vehicle_id
    and owner_id = (select auth.uid())
  returning is_default into removed_default;

  if not found then
    raise exception 'Vehicle not found or not owned by the current user';
  end if;

  if removed_default then
    update public.vehicles
    set is_default = true,
        updated_at = now()
    where id = (
      select id
      from public.vehicles
      where owner_id = (select auth.uid())
      order by created_at, id
      limit 1
    );
  end if;
end;
$$;

revoke all on function public.set_default_vehicle(uuid) from public;
revoke all on function public.delete_vehicle(uuid) from public;
grant execute on function public.set_default_vehicle(uuid) to authenticated;
grant execute on function public.delete_vehicle(uuid) to authenticated;
