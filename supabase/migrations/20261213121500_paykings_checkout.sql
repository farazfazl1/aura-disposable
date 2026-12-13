begin;

create table public.paykings_orders (
  order_id text primary key,
  attempt_id uuid not null unique,
  fingerprint text not null,
  amount_cents integer not null check (amount_cents > 0),
  currency text not null check (currency = 'USD'),
  order_details jsonb not null,
  status text not null default 'processing'
    check (status in ('processing', 'approved', 'declined', 'failed', 'unknown')),
  transaction_id text unique,
  response_code text,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check (status <> 'approved' or (transaction_id is not null and paid_at is not null))
);

alter table public.paykings_orders enable row level security;
revoke all on table public.paykings_orders from public, anon, authenticated;
grant select, insert, update on table public.paykings_orders to service_role;

alter table public.purchase_requests
  add column paykings_order_id text unique references public.paykings_orders (order_id),
  add column paykings_transaction_id text unique,
  add constraint purchase_requests_paykings_ids_pair
    check ((paykings_order_id is null) = (paykings_transaction_id is null));

create function public.protect_purchase_payment_reference()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      if new.paykings_order_id is not null or new.paykings_transaction_id is not null then
        raise insufficient_privilege using message = 'Payment references are set by the checkout server';
      end if;
    elsif new.paykings_order_id is distinct from old.paykings_order_id
      or new.paykings_transaction_id is distinct from old.paykings_transaction_id then
      raise insufficient_privilege using message = 'Payment references are set by the checkout server';
    end if;
  end if;
  return new;
end;
$$;

revoke execute on function public.protect_purchase_payment_reference() from public, anon, authenticated;

create trigger protect_purchase_payment_reference
before insert or update of paykings_order_id, paykings_transaction_id on public.purchase_requests
for each row execute function public.protect_purchase_payment_reference();

create function public.confirm_paykings_purchase(
  p_order_id text,
  p_transaction_id text,
  p_amount_cents integer,
  p_currency text
)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  checkout public.paykings_orders%rowtype;
begin
  select * into checkout
    from public.paykings_orders
    where order_id = p_order_id
    for update;

  if not found then
    return 'not_found';
  end if;
  if checkout.amount_cents is distinct from p_amount_cents
    or checkout.currency is distinct from p_currency
    or p_transaction_id is null
    or (checkout.transaction_id is not null and checkout.transaction_id <> p_transaction_id) then
    return 'mismatch';
  end if;
  if checkout.status = 'approved' then
    return 'approved';
  end if;

  insert into public.purchase_requests (
    product_name, delivery_area, name, email, phone, address,
    quantity, status, delivery_note, paykings_order_id, paykings_transaction_id
  ) values (
    checkout.order_details ->> 'productName',
    checkout.order_details #>> '{customer,deliveryArea}',
    checkout.order_details #>> '{customer,name}',
    checkout.order_details #>> '{customer,email}',
    checkout.order_details #>> '{customer,phone}',
    checkout.order_details #>> '{customer,address}',
    (checkout.order_details ->> 'quantity')::integer,
    'pending',
    checkout.order_details ->> 'deliveryNote',
    p_order_id,
    p_transaction_id
  ) on conflict (paykings_order_id) do nothing;

  update public.paykings_orders
    set status = 'approved',
      transaction_id = p_transaction_id,
      response_code = '100',
      paid_at = now()
    where order_id = p_order_id;

  return 'approved';
end;
$$;

revoke execute on function public.confirm_paykings_purchase(text, text, integer, text)
  from public, anon, authenticated;
grant execute on function public.confirm_paykings_purchase(text, text, integer, text)
  to service_role;

commit;
