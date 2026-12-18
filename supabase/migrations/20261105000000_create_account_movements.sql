create table if not exists public.account_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('garage_visit', 'copilot_conversation')),
  reference_id text not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  summary text not null default '' check (char_length(summary) <= 500),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '1 month'),
  constraint account_movements_user_kind_reference_unique
    unique (user_id, kind, reference_id),
  constraint account_movements_expiry_after_creation
    check (expires_at > created_at)
);

create index if not exists account_movements_user_created_idx
  on public.account_movements (user_id, created_at desc);

create index if not exists account_movements_expiry_idx
  on public.account_movements (expires_at);

alter table public.account_movements enable row level security;

create policy "Users can read their unexpired movements"
  on public.account_movements for select to authenticated
  using ((select auth.uid()) = user_id and expires_at > now());

create policy "Users can create their own movements"
  on public.account_movements for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own movements"
  on public.account_movements for update to authenticated
  using ((select auth.uid()) = user_id and expires_at > now())
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own movements"
  on public.account_movements for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.account_movements to authenticated;

-- Keep the one-month retention rule active even if the user never opens Movimientos.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'purge-expired-account-movements',
  '0 * * * *',
  'delete from public.account_movements where expires_at <= now()'
);
