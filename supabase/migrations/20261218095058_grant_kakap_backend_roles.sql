grant usage on schema public to anon, authenticated;

grant select on public.shops to anon;
grant select on public.products to anon;

grant select, insert, update on public.shops to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, update on public.customers to authenticated;
grant select, insert, update on public.transactions to authenticated;
grant select, insert on public.transaction_items to authenticated;
grant select, insert, update on public.ledger_entries to authenticated;
grant select, insert, update on public.day_closes to authenticated;