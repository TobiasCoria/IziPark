create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'requested',
  created_at timestamptz not null default now()
);

create index if not exists account_deletion_requests_user_created_idx
  on public.account_deletion_requests (user_id, created_at desc);

create unique index if not exists account_deletion_requests_one_pending_per_user_idx
  on public.account_deletion_requests (user_id)
  where status = 'requested';

alter table public.account_deletion_requests enable row level security;

create policy "Users can read their own account deletion requests"
  on public.account_deletion_requests for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.account_deletion_requests to authenticated;
