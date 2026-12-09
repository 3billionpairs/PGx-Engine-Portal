-- Online payments through Razorpay. A row per checkout started; it's paid once payment_id is set.
-- `amount` is what the balance goes up by; the lab paid amount + gst (+ Razorpay's fee, which
-- Razorpay adds at checkout and keeps).
create table public.payments (
  order_id   text primary key,  -- Razorpay's order_…
  lab_id     uuid not null references public.labs (id) on delete cascade,
  amount     numeric(12,2) not null check (amount > 0),
  gst        numeric(12,2) not null check (gst >= 0),
  payment_id text unique,       -- Razorpay's pay_…, set when paid
  created_at timestamptz not null default now(),
  paid_at    timestamptz
);
create index on public.payments (lab_id, created_at desc);
-- No policies: only the server (secret key) reads or writes payments.
alter table public.payments enable row level security;
revoke all on public.payments from anon, authenticated;
grant all on public.payments to service_role;

-- Credits the lab for a paid order, once. Both the checkout's success callback and Razorpay's
-- webhook call this; whichever comes second gets null and does nothing.
create function public.payment_received(p_order text, p_payment text) returns numeric
language plpgsql security definer set search_path = public as $$
declare v payments;
begin
  update payments set payment_id = p_payment, paid_at = now()
    where order_id = p_order and payment_id is null
    returning * into v;
  if not found then return null; end if;
  update labs set balance = balance + v.amount where id = v.lab_id;
  insert into wallet_txns (lab_id, amount, kind, note)
    values (v.lab_id, v.amount, 'topup', 'Online payment ' || p_payment);
  return v.amount;
end $$;

revoke execute on function public.payment_received from public, anon, authenticated;
grant execute on function public.payment_received to service_role;
