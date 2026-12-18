create extension if not exists pgcrypto;

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  slug text not null unique,
  tagline text not null default 'Melayani sepenuh hati, pesan mudah lewat WhatsApp',
  whatsapp_number text,
  daily_target integer not null default 350000 check (daily_target >= 0),
  owner_id uuid references auth.users(id) on delete set null,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  shop_id uuid references public.shops(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'demo')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  aliases text[] not null default '{}',
  price numeric(14,2) not null check (price >= 0),
  cost numeric(14,2) not null default 0 check (cost >= 0),
  cost_revision integer not null default 0 check (cost_revision >= 0),
  stock numeric(14,2) not null default 0 check (stock >= 0),
  unit text not null default 'pcs',
  low_stock_threshold numeric(14,2) not null default 5 check (low_stock_threshold >= 0),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (shop_id, name)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone_masked text,
  phone text,
  debt_balance numeric(14,2) not null default 0 check (debt_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  type text not null check (type in ('sale', 'sale_credit', 'restock')),
  total numeric(14,2) not null check (total >= 0),
  customer_id uuid references public.customers(id) on delete set null,
  customer_name text,
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  source text not null default 'typed' check (source in ('voice', 'typed')),
  raw_transcript text not null default '',
  parser_source text not null default 'rule_fallback'
    check (parser_source in ('gemini', 'rule_fallback')),
  was_edited boolean not null default false,
  duration_ms integer not null default 4000 check (duration_ms >= 0),
  idempotency_key text not null,
  request_fingerprint text
    check (request_fingerprint is null or request_fingerprint ~ '^[a-f0-9]{64}$'),
  voided_at timestamptz,
  void_reason text,
  created_at timestamptz not null default now(),
  unique (shop_id, idempotency_key)
);

create table public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  qty numeric(14,2) not null check (qty > 0),
  unit_price numeric(14,2) not null check (unit_price >= 0),
  unit_cost numeric(14,2) not null check (unit_cost >= 0),
  previous_cost numeric(14,2) check (previous_cost >= 0),
  cost_revision_after integer check (cost_revision_after >= 0)
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  type text not null check (type in ('debt', 'payment')),
  amount numeric(14,2) not null check (amount > 0),
  transaction_id uuid references public.transactions(id) on delete set null,
  note text not null default '',
  idempotency_key text,
  created_at timestamptz not null default now(),
  unique (shop_id, idempotency_key)
);

create table public.day_closes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops(id) on delete cascade,
  date_key text not null,
  opening_cash numeric(14,2) not null check (opening_cash >= 0),
  cash_in numeric(14,2) not null check (cash_in >= 0),
  cash_out numeric(14,2) not null default 0 check (cash_out >= 0),
  cash_flow_complete boolean not null default false,
  debt_new numeric(14,2) not null check (debt_new >= 0),
  debt_paid numeric(14,2) not null check (debt_paid >= 0),
  closing_cash numeric(14,2) not null check (closing_cash >= 0),
  difference numeric(14,2) not null,
  note text,
  created_at timestamptz not null default now(),
  unique (shop_id, date_key)
);

create index products_shop_name_idx on public.products (shop_id, name);
create index customers_shop_name_idx on public.customers (shop_id, name);
create index transactions_shop_created_idx on public.transactions (shop_id, created_at desc);
create index ledger_shop_customer_created_idx
  on public.ledger_entries (shop_id, customer_id, created_at desc);
create index day_closes_shop_date_idx on public.day_closes (shop_id, date_key);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger shops_set_updated_at
before update on public.shops
for each row execute function public.set_updated_at();

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger products_set_updated_at
before update on public.products
for each row execute function public.set_updated_at();

create trigger customers_set_updated_at
before update on public.customers
for each row execute function public.set_updated_at();

alter table public.shops enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.day_closes enable row level security;

create policy "public can read storefront shops"
on public.shops for select to anon
using (is_demo = false);

create policy "authenticated users can read their shops"
on public.shops for select to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = shops.id
  )
);

create policy "authenticated users can create their shop"
on public.shops for insert to authenticated
with check (owner_id = (select auth.uid()));

create policy "owners can update their shop"
on public.shops for update to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = shops.id
      and p.role = 'owner'
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = shops.id
      and p.role = 'owner'
  )
);

create policy "users can read their profile"
on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy "users can create their profile"
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

create policy "users can update their profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "public can read public products"
on public.products for select to anon
using (
  is_public = true
  and exists (
    select 1
    from public.shops s
    where s.id = products.shop_id
      and s.is_demo = false
  )
);

create policy "members can read shop products"
on public.products for select to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = products.shop_id
  )
);

create policy "owners can insert products"
on public.products for insert to authenticated
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = products.shop_id
      and p.role = 'owner'
  )
);

create policy "owners can update products"
on public.products for update to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = products.shop_id
      and p.role = 'owner'
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = products.shop_id
      and p.role = 'owner'
  )
);

create policy "owners can delete products"
on public.products for delete to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = products.shop_id
      and p.role = 'owner'
  )
);

create policy "members can read shop customers"
on public.customers for select to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = customers.shop_id
  )
);

create policy "members can write shop customers"
on public.customers for insert to authenticated
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = customers.shop_id
  )
);

create policy "members can update shop customers"
on public.customers for update to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = customers.shop_id
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = customers.shop_id
  )
);

create policy "members can read shop transactions"
on public.transactions for select to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = transactions.shop_id
  )
);

create policy "members can insert shop transactions"
on public.transactions for insert to authenticated
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = transactions.shop_id
  )
);

create policy "owners can void shop transactions"
on public.transactions for update to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = transactions.shop_id
      and p.role = 'owner'
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = transactions.shop_id
      and p.role = 'owner'
  )
);

create policy "members can read transaction items"
on public.transaction_items for select to authenticated
using (
  exists (
    select 1
    from public.transactions t
    join public.profiles p on p.shop_id = t.shop_id
    where t.id = transaction_items.transaction_id
      and p.id = (select auth.uid())
  )
);

create policy "members can insert transaction items"
on public.transaction_items for insert to authenticated
with check (
  exists (
    select 1
    from public.transactions t
    join public.profiles p on p.shop_id = t.shop_id
    where t.id = transaction_items.transaction_id
      and p.id = (select auth.uid())
  )
);

create policy "members can read ledger entries"
on public.ledger_entries for select to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = ledger_entries.shop_id
  )
);

create policy "members can write ledger entries"
on public.ledger_entries for insert to authenticated
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = ledger_entries.shop_id
  )
);

create policy "owners can update ledger entries"
on public.ledger_entries for update to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = ledger_entries.shop_id
      and p.role = 'owner'
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = ledger_entries.shop_id
      and p.role = 'owner'
  )
);

create policy "members can read day closes"
on public.day_closes for select to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = day_closes.shop_id
  )
);

create policy "owners can write day closes"
on public.day_closes for insert to authenticated
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = day_closes.shop_id
      and p.role = 'owner'
  )
);

create policy "owners can update day closes"
on public.day_closes for update to authenticated
using (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = day_closes.shop_id
      and p.role = 'owner'
  )
)
with check (
  exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.shop_id = day_closes.shop_id
      and p.role = 'owner'
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kakap-assets',
  'kakap-assets',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "public can view kakap assets"
on storage.objects for select to anon, authenticated
using (bucket_id = 'kakap-assets');

create policy "members can upload kakap assets"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'kakap-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and (storage.foldername(name))[1] = p.shop_id::text
  )
);

create policy "members can update kakap assets"
on storage.objects for update to authenticated
using (
  bucket_id = 'kakap-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and (storage.foldername(name))[1] = p.shop_id::text
  )
)
with check (
  bucket_id = 'kakap-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and (storage.foldername(name))[1] = p.shop_id::text
  )
);

create policy "members can delete kakap assets"
on storage.objects for delete to authenticated
using (
  bucket_id = 'kakap-assets'
  and exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and (storage.foldername(name))[1] = p.shop_id::text
  )
);