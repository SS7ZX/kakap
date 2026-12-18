create table if not exists public.rate_limit_buckets (
  key_hash text not null,
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  expires_at timestamptz not null,
  primary key (key_hash, window_start)
);

create index if not exists rate_limit_buckets_expires_idx
  on public.rate_limit_buckets (expires_at);

alter table public.rate_limit_buckets enable row level security;

grant select, insert, update on public.rate_limit_buckets to anon, authenticated;
grant usage on schema public to anon, authenticated;

create or replace function public.consume_rate_limit(
  p_key_hash text,
  p_window_start timestamptz,
  p_expires_at timestamptz,
  p_max_requests integer
)
returns table (count integer, allowed boolean)
language sql
set search_path = ''
as $$
  insert into public.rate_limit_buckets
    (key_hash, window_start, count, expires_at)
  values
    (p_key_hash, p_window_start, 1, p_expires_at)
  on conflict (key_hash, window_start)
  do update set
    count = public.rate_limit_buckets.count + 1,
    expires_at = greatest(public.rate_limit_buckets.expires_at, excluded.expires_at)
  returning
    public.rate_limit_buckets.count,
    public.rate_limit_buckets.count <= p_max_requests;
$$;

revoke all on function public.consume_rate_limit(text,timestamptz,timestamptz,integer)
  from public;
grant execute on function public.consume_rate_limit(text,timestamptz,timestamptz,integer)
  to anon, authenticated;