alter table public.ledger_entries
  add column if not exists request_fingerprint text
    check (
      request_fingerprint is null
      or request_fingerprint ~ '^[a-f0-9]{64}$'
    );