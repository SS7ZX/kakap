alter table public.shops
  add column if not exists owner_pin_hash text;

alter table public.profiles
  add column if not exists demo_instance_id uuid;