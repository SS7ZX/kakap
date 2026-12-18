revoke all privileges on all tables in schema public from anon, authenticated;
grant select (id) on public.shops to anon, authenticated;
grant select on public.profiles to authenticated;

drop policy if exists "authenticated users can read their shops" on public.shops;
create policy "authenticated owners can read their shop id"
on public.shops for select to authenticated
using (owner_id = (select auth.uid()));

alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

drop policy if exists "users can create their profile" on public.profiles;
drop policy if exists "users can update their profile" on public.profiles;
drop policy if exists "anon consume rate limit" on public.rate_limit_buckets;
drop policy if exists "authenticated consume rate limit" on public.rate_limit_buckets;

revoke all privileges on public.rate_limit_buckets from anon, authenticated;
revoke all privileges on function public.consume_rate_limit(text, timestamptz, timestamptz, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, timestamptz, timestamptz, integer)
  to service_role;

create index if not exists profiles_shop_id_idx
  on public.profiles (shop_id);
create index if not exists shops_owner_id_idx
  on public.shops (owner_id);
create index if not exists transactions_customer_id_idx
  on public.transactions (customer_id);
create index if not exists transaction_items_transaction_id_idx
  on public.transaction_items (transaction_id);
create index if not exists transaction_items_product_id_idx
  on public.transaction_items (product_id);
create index if not exists ledger_entries_customer_id_idx
  on public.ledger_entries (customer_id);
create index if not exists ledger_entries_transaction_id_idx
  on public.ledger_entries (transaction_id);