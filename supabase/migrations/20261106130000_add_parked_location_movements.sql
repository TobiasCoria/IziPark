alter table public.account_movements
  drop constraint if exists account_movements_kind_check;

alter table public.account_movements
  add constraint account_movements_kind_check
  check (kind in ('garage_visit', 'copilot_conversation', 'parked_location'));
