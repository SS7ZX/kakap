create or replace function public.create_transaction_atomic(
  p_shop_id uuid,
  p_type text,
  p_items jsonb,
  p_customer_id uuid,
  p_customer_name text,
  p_paid_amount numeric,
  p_source text,
  p_raw_transcript text,
  p_parser_source text,
  p_was_edited boolean,
  p_duration_ms integer,
  p_idempotency_key text,
  p_request_fingerprint text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_existing public.transactions%rowtype;
  v_transaction public.transactions%rowtype;
  v_customer public.customers%rowtype;
  v_product public.products%rowtype;
  v_input record;
  v_lock record;
  v_stock_check record;
  v_name text;
  v_product_id uuid;
  v_customer_id uuid;
  v_resolved_ids uuid[];
  v_count integer;
  v_matches integer;
  v_qty numeric;
  v_unit_price numeric;
  v_unit_cost numeric;
  v_line_total numeric;
  v_total numeric := 0;
  v_paid_amount numeric;
  v_remaining_debt numeric;
  v_customer_balance numeric := 0;
  v_customer_name text;
  v_previous_cost numeric;
  v_cost_revision_after integer;
begin
  if p_shop_id is null
    or p_type is null
    or p_type not in ('sale', 'sale_credit', 'restock')
    or jsonb_typeof(p_items) is distinct from 'array'
    or p_idempotency_key is null
    or length(p_idempotency_key) < 8
    or length(p_idempotency_key) > 100
    or p_request_fingerprint is null
    or p_request_fingerprint !~ '^[a-f0-9]{64}$'
    or p_source is null
    or p_source not in ('voice', 'typed')
    or p_parser_source is null
    or p_parser_source not in ('gemini', 'rule_fallback')
    or p_duration_ms is null
    or p_duration_ms < 0
    or p_duration_ms > 600000
  then
    raise exception using errcode = 'P1001', message = 'invalid_transaction';
  end if;

  v_count := jsonb_array_length(p_items);
  if v_count < 1 or v_count > 100 then
    raise exception using errcode = 'P1001', message = 'invalid_transaction_items';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_shop_id::text || ':transaction:' || p_idempotency_key,
      0
    )
  );

  select *
  into v_existing
  from public.transactions
  where shop_id = p_shop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_fingerprint is distinct from p_request_fingerprint then
      raise exception using errcode = 'P1006', message = 'idempotency_conflict';
    end if;
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  for v_name in
    select distinct coalesce(
      pg_catalog.lower(pg_catalog.btrim(item->>'name')),
      ''
    )
    from pg_catalog.jsonb_array_elements(p_items) as input(item)
    order by 1
  loop
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(
        p_shop_id::text || ':product:' || v_name,
        0
      )
    );
  end loop;

  v_resolved_ids := array_fill(null::uuid, array[v_count]);

  for v_input in
    select item, item_order
    from pg_catalog.jsonb_array_elements(p_items) with ordinality as input(item, item_order)
  loop
    if pg_catalog.jsonb_typeof(v_input.item) is distinct from 'object'
      or nullif(pg_catalog.btrim(v_input.item->>'name'), '') is null
      or pg_catalog.length(v_input.item->>'name') > 80
    then
      raise exception using errcode = 'P1001', message = 'invalid_transaction_item';
    end if;

    begin
      v_qty := (v_input.item->>'qty')::numeric;
    exception when invalid_text_representation then
      raise exception using errcode = 'P1001', message = 'invalid_quantity';
    end;

    if v_qty is null
      or v_qty <= 0
      or v_qty > 100000
      or v_qty * 100 <> pg_catalog.trunc(v_qty * 100)
    then
      raise exception using errcode = 'P1001', message = 'invalid_quantity';
    end if;

    v_product_id := null;
    if nullif(v_input.item->>'productId', '') is not null then
      begin
        v_product_id := (v_input.item->>'productId')::uuid;
      exception when invalid_text_representation then
        raise exception using errcode = 'P1001', message = 'invalid_product_id';
      end;

      if not exists (
        select 1
        from public.products
        where id = v_product_id
          and shop_id = p_shop_id
      ) then
        v_product_id := null;
      end if;
    end if;

    if v_product_id is null then
      select id
      into v_product_id
      from public.products
      where shop_id = p_shop_id
        and pg_catalog.lower(name) =
          pg_catalog.lower(pg_catalog.btrim(v_input.item->>'name'))
      order by id
      limit 1;
    end if;

    if v_product_id is null and p_type <> 'restock' then
      raise exception using errcode = 'P1002', message = 'product_not_found';
    end if;
    v_resolved_ids[v_input.item_order] := v_product_id;
  end loop;

  for v_lock in
    select distinct resolved.product_id
    from pg_catalog.unnest(v_resolved_ids) as resolved(product_id)
    where resolved.product_id is not null
    order by resolved.product_id
  loop
    perform 1
    from public.products
    where id = v_lock.product_id
      and shop_id = p_shop_id
    for update;

    if not found then
      raise exception using errcode = 'P1002', message = 'product_not_found';
    end if;
  end loop;

  v_customer_id := p_customer_id;
  if v_customer_id is null
    and nullif(pg_catalog.btrim(p_customer_name), '') is not null
  then
    select count(*)
    into v_matches
    from public.customers
    where shop_id = p_shop_id
      and pg_catalog.lower(name) =
        pg_catalog.lower(pg_catalog.btrim(p_customer_name));

    if v_matches > 1 then
      raise exception using errcode = 'P1001', message = 'customer_name_ambiguous';
    elsif v_matches = 1 then
      select *
      into v_customer
      from public.customers
      where shop_id = p_shop_id
        and pg_catalog.lower(name) =
          pg_catalog.lower(pg_catalog.btrim(p_customer_name))
      order by id
      limit 1
      for update;
      v_customer_id := v_customer.id;
    end if;
  elsif v_customer_id is not null then
    select *
    into v_customer
    from public.customers
    where id = v_customer_id
      and shop_id = p_shop_id
    for update;

    if not found then
      raise exception using errcode = 'P1002', message = 'customer_not_found';
    end if;
  end if;

  if p_type = 'sale_credit' and v_customer_id is null then
    if nullif(pg_catalog.btrim(p_customer_name), '') is not null then
      raise exception using errcode = 'P1002', message = 'customer_not_found';
    end if;
    raise exception using errcode = 'P1001', message = 'credit_customer_required';
  end if;

  for v_input in
    select item, item_order
    from pg_catalog.jsonb_array_elements(p_items) with ordinality as input(item, item_order)
  loop
    v_qty := (v_input.item->>'qty')::numeric;
    if p_type = 'restock' then
      begin
        v_unit_price := (v_input.item->>'unitPrice')::numeric;
      exception when invalid_text_representation then
        raise exception using errcode = 'P1001', message = 'invalid_restock_cost';
      end;
      if v_unit_price is null
        or v_unit_price < 0
        or v_unit_price > 100000000
        or v_unit_price <> pg_catalog.trunc(v_unit_price)
      then
        raise exception using errcode = 'P1001', message = 'invalid_restock_cost';
      end if;
    else
      select price
      into v_unit_price
      from public.products
      where id = v_resolved_ids[v_input.item_order]
        and shop_id = p_shop_id;
    end if;

    v_line_total := pg_catalog.round(v_qty * v_unit_price, 0);
    v_total := v_total + v_line_total;
    if v_total > 100000000 then
      raise exception using errcode = 'P1008', message = 'transaction_total_exceeded';
    end if;
  end loop;

  v_paid_amount := coalesce(
    p_paid_amount,
    case when p_type = 'sale' then v_total else 0 end
  );
  if v_paid_amount < 0
    or v_paid_amount > 100000000
    or v_paid_amount <> pg_catalog.trunc(v_paid_amount)
    or v_paid_amount > v_total
    or (p_type = 'sale' and v_paid_amount <> v_total)
  then
    raise exception using errcode = 'P1001', message = 'invalid_paid_amount';
  end if;

  if p_type <> 'restock' then
    for v_stock_check in
      select
        resolved.product_id,
        sum((input.item->>'qty')::numeric) as requested_qty
      from pg_catalog.jsonb_array_elements(p_items) with ordinality as input(item, item_order)
      join pg_catalog.unnest(v_resolved_ids) with ordinality as resolved(product_id, item_order)
        using (item_order)
      where resolved.product_id is not null
      group by resolved.product_id
      order by resolved.product_id
    loop
      select stock
      into v_qty
      from public.products
      where id = v_stock_check.product_id
        and shop_id = p_shop_id;

      if v_qty < v_stock_check.requested_qty then
        raise exception using errcode = 'P1004', message = 'insufficient_stock';
      end if;
    end loop;
  end if;

  if p_type = 'sale_credit' then
    select greatest(
      coalesce(sum(case when type = 'debt' then amount else -amount end), 0),
      0
    )
    into v_customer_balance
    from public.ledger_entries
    where shop_id = p_shop_id
      and customer_id = v_customer_id;
  end if;

  v_customer_name := coalesce(
    v_customer.name,
    nullif(pg_catalog.btrim(p_customer_name), '')
  );

  insert into public.transactions (
    shop_id,
    type,
    total,
    customer_id,
    customer_name,
    paid_amount,
    source,
    raw_transcript,
    parser_source,
    was_edited,
    duration_ms,
    idempotency_key,
    request_fingerprint
  )
  values (
    p_shop_id,
    p_type,
    v_total,
    v_customer_id,
    v_customer_name,
    v_paid_amount,
    p_source,
    coalesce(p_raw_transcript, ''),
    p_parser_source,
    coalesce(p_was_edited, false),
    p_duration_ms,
    p_idempotency_key,
    p_request_fingerprint
  )
  on conflict (shop_id, idempotency_key) do nothing
  returning * into v_transaction;

  if not found then
    select *
    into v_existing
    from public.transactions
    where shop_id = p_shop_id
      and idempotency_key = p_idempotency_key;

    if v_existing.request_fingerprint is distinct from p_request_fingerprint then
      raise exception using errcode = 'P1006', message = 'idempotency_conflict';
    end if;
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  for v_input in
    select item, item_order
    from pg_catalog.jsonb_array_elements(p_items) with ordinality as input(item, item_order)
  loop
    v_qty := (v_input.item->>'qty')::numeric;
    v_product_id := v_resolved_ids[v_input.item_order];
    v_previous_cost := null;
    v_cost_revision_after := null;

    if v_product_id is null then
      v_name := pg_catalog.btrim(v_input.item->>'name');
      v_unit_price := (v_input.item->>'unitPrice')::numeric;
      insert into public.products (
        shop_id,
        name,
        aliases,
        price,
        cost,
        stock,
        unit
      )
      values (
        p_shop_id,
        v_name,
        array[]::text[],
        v_unit_price,
        v_unit_price,
        0,
        'pcs'
      )
      returning * into v_product;
      v_product_id := v_product.id;
      v_resolved_ids[v_input.item_order] := v_product_id;
    else
      select *
      into v_product
      from public.products
      where id = v_product_id
        and shop_id = p_shop_id
      for update;

      if not found then
        raise exception using errcode = 'P1002', message = 'product_not_found';
      end if;
    end if;

    if p_type = 'restock' then
      v_unit_price := (v_input.item->>'unitPrice')::numeric;
      v_unit_cost := v_unit_price;
      v_previous_cost := v_product.cost;
      v_cost_revision_after := v_product.cost_revision + 1;

      update public.products
      set stock = stock + v_qty,
          cost = v_unit_price,
          cost_revision = v_cost_revision_after
      where id = v_product_id
        and shop_id = p_shop_id;
    else
      v_unit_price := v_product.price;
      v_unit_cost := v_product.cost;

      update public.products
      set stock = stock - v_qty
      where id = v_product_id
        and shop_id = p_shop_id;
    end if;

    insert into public.transaction_items (
      transaction_id,
      product_id,
      name,
      qty,
      unit_price,
      unit_cost,
      previous_cost,
      cost_revision_after
    )
    values (
      v_transaction.id,
      v_product_id,
      v_product.name,
      v_qty,
      v_unit_price,
      v_unit_cost,
      v_previous_cost,
      v_cost_revision_after
    );
  end loop;

  if p_type = 'sale_credit' then
    v_remaining_debt := v_total - v_paid_amount;
    if v_remaining_debt > 0 then
      insert into public.ledger_entries (
        shop_id,
        customer_id,
        type,
        amount,
        transaction_id,
        note,
        idempotency_key
      )
      values (
        p_shop_id,
        v_customer_id,
        'debt',
        v_remaining_debt,
        v_transaction.id,
        'Kasbon transaksi',
        'tx:' || p_idempotency_key
      );

      update public.customers
      set debt_balance = v_customer_balance + v_remaining_debt
      where id = v_customer_id
        and shop_id = p_shop_id;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'duplicate', false,
    'transaction', to_jsonb(v_transaction)
  );
end;
$$;

revoke all on function public.create_transaction_atomic(
  uuid, text, jsonb, uuid, text, numeric, text, text, text, boolean, integer, text, text
) from public, anon, authenticated;
grant execute on function public.create_transaction_atomic(
  uuid, text, jsonb, uuid, text, numeric, text, text, text, boolean, integer, text, text
) to service_role;

create or replace function public.record_debt_payment_atomic(
  p_shop_id uuid,
  p_customer_id uuid,
  p_customer_name text,
  p_amount numeric,
  p_note text,
  p_idempotency_key text,
  p_request_fingerprint text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_existing public.ledger_entries%rowtype;
  v_payment public.ledger_entries%rowtype;
  v_customer public.customers%rowtype;
  v_customer_id uuid;
  v_matches integer;
  v_balance numeric;
begin
  if p_shop_id is null
    or (p_customer_id is null and nullif(pg_catalog.btrim(p_customer_name), '') is null)
    or p_amount is null
    or p_amount <= 0
    or p_amount > 100000000
    or p_amount <> pg_catalog.trunc(p_amount)
    or p_idempotency_key is null
    or length(p_idempotency_key) < 8
    or length(p_idempotency_key) > 100
    or p_request_fingerprint is null
    or p_request_fingerprint !~ '^[a-f0-9]{64}$'
    or pg_catalog.length(coalesce(p_note, '')) > 200
  then
    raise exception using errcode = 'P1001', message = 'invalid_payment';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      p_shop_id::text || ':payment:' || p_idempotency_key,
      0
    )
  );

  select *
  into v_existing
  from public.ledger_entries
  where shop_id = p_shop_id
    and idempotency_key = p_idempotency_key;

  if found then
    if v_existing.request_fingerprint is distinct from p_request_fingerprint then
      raise exception using errcode = 'P1006', message = 'idempotency_conflict';
    end if;
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  v_customer_id := p_customer_id;
  if v_customer_id is null then
    select count(*)
    into v_matches
    from public.customers
    where shop_id = p_shop_id
      and pg_catalog.lower(name) =
        pg_catalog.lower(pg_catalog.btrim(p_customer_name));

    if v_matches > 1 then
      raise exception using errcode = 'P1001', message = 'customer_name_ambiguous';
    elsif v_matches = 0 then
      raise exception using errcode = 'P1002', message = 'customer_not_found';
    end if;

    select id
    into v_customer_id
    from public.customers
    where shop_id = p_shop_id
      and pg_catalog.lower(name) =
        pg_catalog.lower(pg_catalog.btrim(p_customer_name))
    order by id
    limit 1
    for update;
  end if;

  select *
  into v_customer
  from public.customers
  where id = v_customer_id
    and shop_id = p_shop_id
  for update;

  if not found then
    raise exception using errcode = 'P1002', message = 'customer_not_found';
  end if;

  select greatest(
    coalesce(sum(case when type = 'debt' then amount else -amount end), 0),
    0
  )
  into v_balance
  from public.ledger_entries
  where shop_id = p_shop_id
    and customer_id = v_customer_id;

  if p_amount > v_balance then
    raise exception using errcode = 'P1005', message = 'payment_exceeds_balance';
  end if;

  insert into public.ledger_entries (
    shop_id,
    customer_id,
    type,
    amount,
    note,
    idempotency_key,
    request_fingerprint
  )
  values (
    p_shop_id,
    v_customer_id,
    'payment',
    p_amount,
    coalesce(nullif(pg_catalog.btrim(p_note), ''), 'Pembayaran kasbon'),
    p_idempotency_key,
    p_request_fingerprint
  )
  on conflict (shop_id, idempotency_key) do nothing
  returning * into v_payment;

  if not found then
    select *
    into v_existing
    from public.ledger_entries
    where shop_id = p_shop_id
      and idempotency_key = p_idempotency_key;

    if v_existing.request_fingerprint is distinct from p_request_fingerprint then
      raise exception using errcode = 'P1006', message = 'idempotency_conflict';
    end if;
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  update public.customers
  set debt_balance = v_balance - p_amount
  where id = v_customer_id
    and shop_id = p_shop_id;

  return jsonb_build_object('ok', true, 'duplicate', false);
end;
$$;

revoke all on function public.record_debt_payment_atomic(
  uuid, uuid, text, numeric, text, text, text
) from public, anon, authenticated;
grant execute on function public.record_debt_payment_atomic(
  uuid, uuid, text, numeric, text, text, text
) to service_role;

create or replace function public.void_transaction_atomic(
  p_shop_id uuid,
  p_transaction_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_transaction public.transactions%rowtype;
  v_customer public.customers%rowtype;
  v_item record;
  v_product_id uuid;
  v_current_stock numeric;
  v_required_stock numeric;
  v_customer_balance numeric;
  v_original_debt numeric;
  v_reversal numeric;
  v_has_correction boolean;
begin
  if p_shop_id is null
    or p_transaction_id is null
    or nullif(pg_catalog.btrim(p_reason), '') is null
    or pg_catalog.length(p_reason) > 200
  then
    raise exception using errcode = 'P1001', message = 'invalid_void_request';
  end if;

  select *
  into v_transaction
  from public.transactions
  where id = p_transaction_id
    and shop_id = p_shop_id
  for update;

  if not found then
    raise exception using errcode = 'P1002', message = 'transaction_not_found';
  end if;

  if v_transaction.voided_at is not null then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  for v_product_id in
    select distinct item.product_id
    from public.transaction_items as item
    where item.transaction_id = p_transaction_id
      and item.product_id is not null
    order by item.product_id
  loop
    perform 1
    from public.products
    where id = v_product_id
      and shop_id = p_shop_id
    for update;
  end loop;

  if v_transaction.type = 'restock' then
    for v_item in
      select item.product_id, sum(item.qty) as required_qty
      from public.transaction_items as item
      join public.products as product
        on product.id = item.product_id
       and product.shop_id = p_shop_id
      where item.transaction_id = p_transaction_id
        and item.product_id is not null
      group by item.product_id
      order by item.product_id
    loop
      select stock
      into v_current_stock
      from public.products
      where id = v_item.product_id
        and shop_id = p_shop_id;

      if v_current_stock < v_item.required_qty then
        raise exception using errcode = 'P1007', message = 'restock_already_used';
      end if;
    end loop;
  end if;

  if v_transaction.type = 'sale_credit'
    and v_transaction.customer_id is not null
  then
    select *
    into v_customer
    from public.customers
    where id = v_transaction.customer_id
      and shop_id = p_shop_id
    for update;

    if found then
      select greatest(
        coalesce(sum(case when type = 'debt' then amount else -amount end), 0),
        0
      )
      into v_customer_balance
      from public.ledger_entries
      where shop_id = p_shop_id
        and customer_id = v_transaction.customer_id;

      select coalesce(sum(amount), 0)
      into v_original_debt
      from public.ledger_entries
      where shop_id = p_shop_id
        and customer_id = v_transaction.customer_id
        and transaction_id = p_transaction_id
        and type = 'debt';

      select exists (
        select 1
        from public.ledger_entries
        where shop_id = p_shop_id
          and idempotency_key = 'void:' || v_transaction.idempotency_key
      )
      into v_has_correction;

      v_reversal := case
        when v_has_correction then 0
        else least(v_customer_balance, v_original_debt)
      end;

      if v_reversal > 0 then
        insert into public.ledger_entries (
          shop_id,
          customer_id,
          type,
          amount,
          transaction_id,
          note,
          idempotency_key
        )
        values (
          p_shop_id,
          v_transaction.customer_id,
          'payment',
          v_reversal,
          p_transaction_id,
          'Pembatalan transaksi: ' || pg_catalog.btrim(p_reason),
          'void:' || v_transaction.idempotency_key
        );
      end if;

      update public.customers
      set debt_balance = greatest(v_customer_balance - v_reversal, 0)
      where id = v_transaction.customer_id
        and shop_id = p_shop_id;
    end if;
  end if;

  for v_item in
    select product_id, sum(qty) as qty
    from public.transaction_items
    where transaction_id = p_transaction_id
      and product_id is not null
    group by product_id
    order by product_id
  loop
    update public.products
    set stock = case
      when v_transaction.type = 'restock' then stock - v_item.qty
      else stock + v_item.qty
    end
    where id = v_item.product_id
      and shop_id = p_shop_id;
  end loop;

  update public.transactions
  set voided_at = pg_catalog.now(),
      void_reason = pg_catalog.btrim(p_reason)
  where id = p_transaction_id
    and shop_id = p_shop_id;

  return jsonb_build_object('ok', true, 'duplicate', false);
end;
$$;

revoke all on function public.void_transaction_atomic(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.void_transaction_atomic(uuid, uuid, text)
  to service_role;