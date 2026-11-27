-- PGx Engine schema.
-- Lab users can only READ their own rows (RLS). Every write goes through server code
-- with the secret key, or through the security-definer functions below.

-- Labs we've onboarded. A row here is what allows an email to create an account.
create table public.labs (
  id               uuid primary key default gen_random_uuid(),
  email            text not null unique check (email = lower(email)),
  name             text not null,
  price_per_report numeric(10,2) not null default 1500 check (price_per_report >= 0),
  balance          numeric(12,2) not null default 0 check (balance >= 0),
  user_id          uuid unique references auth.users on delete set null,
  created_at       timestamptz not null default now()
);

create sequence public.batch_no;
create table public.batches (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique default 'B-' || lpad(nextval('public.batch_no')::text, 5, '0'),
  lab_id           uuid not null references public.labs on delete cascade,
  price_per_report numeric(10,2) not null,
  created_by       text not null,
  created_at       timestamptz not null default now()
);

-- One row per sample sent to the pipeline.
create table public.reports (
  id              uuid primary key default gen_random_uuid(),
  lab_id          uuid not null references public.labs on delete cascade,
  batch_id        uuid not null references public.batches on delete cascade,
  sample_id       text not null,
  patient         jsonb not null,  -- basicInfo from LIMS: {patient, specimen, order}
  requested_drugs jsonb not null,  -- [{id, name}], passed to the pipeline as-is
  gvcf_url        text not null,
  status          text not null default 'processing'
                  check (status in ('processing', 'ready', 'signed', 'failed')),
  failure_reason  text,
  signed_with     jsonb,           -- snapshot of the signatures stamped on the report
  signed_by       text,
  signed_at       timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index on public.reports (lab_id, status);
create index on public.reports (batch_id);
-- A sample is charged once while live; failed samples can be resubmitted.
create unique index reports_one_live_per_sample on public.reports (lab_id, sample_id) where status <> 'failed';

create table public.signatures (
  id          uuid primary key default gen_random_uuid(),
  lab_id      uuid not null references public.labs on delete cascade,
  role        text not null check (role in ('analysed', 'approved')),
  name        text not null,
  designation text not null default '',
  image       text not null check (image like 'data:image/png;base64,%' and length(image) < 400000),
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index signatures_one_default on public.signatures (lab_id, role) where is_default;

create table public.wallet_txns (
  id         bigint generated always as identity primary key,
  lab_id     uuid not null references public.labs on delete cascade,
  amount     numeric(12,2) not null,  -- + credit, - debit
  kind       text not null check (kind in ('topup', 'charge', 'refund', 'adjustment')),
  batch_id   uuid references public.batches on delete set null,
  note       text not null default '',
  created_at timestamptz not null default now()
);
create index on public.wallet_txns (lab_id, created_at desc);

-- ---------- read access ----------
create function public.my_lab_id() returns uuid
language sql stable security definer set search_path = public
as $$ select id from labs where user_id = auth.uid() $$;

alter table public.labs        enable row level security;
alter table public.batches     enable row level security;
alter table public.reports     enable row level security;
alter table public.signatures  enable row level security;
alter table public.wallet_txns enable row level security;

create policy own on public.labs        for select to authenticated using (id = public.my_lab_id());
create policy own on public.batches     for select to authenticated using (lab_id = public.my_lab_id());
create policy own on public.reports     for select to authenticated using (lab_id = public.my_lab_id());
create policy own on public.signatures  for select to authenticated using (lab_id = public.my_lab_id());
create policy own on public.wallet_txns for select to authenticated using (lab_id = public.my_lab_id());

create view public.batch_summary with (security_invoker = true) as
select b.*,
  count(r.id)::int                                   as total,
  count(r.id) filter (where r.status = 'processing')::int as processing,
  count(r.id) filter (where r.status = 'ready')::int      as ready,
  count(r.id) filter (where r.status = 'signed')::int     as signed,
  count(r.id) filter (where r.status = 'failed')::int     as failed
from public.batches b
left join public.reports r on r.batch_id = b.id
group by b.id;

-- ---------- sign-up allowlist ----------
-- Only emails present in public.labs can create an account; the account is linked to that lab.
create function public.claim_lab() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update labs set user_id = new.id where email = lower(new.email) and user_id is null;
  if not found then
    raise exception 'This email is not registered with PGx Engine';
  end if;
  return new;
end $$;

create trigger claim_lab after insert on auth.users
for each row execute function public.claim_lab();

-- ---------- money ----------
-- Charge the wallet and create the batch in one transaction. All or nothing.
create function public.submit_batch(p_lab uuid, p_user text, p_samples jsonb) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_price   numeric;
  v_balance numeric;
  v_n       int := jsonb_array_length(p_samples);
  v_cost    numeric;
  v_batch   uuid;
begin
  select price_per_report, balance into v_price, v_balance from labs where id = p_lab for update;
  if not found then raise exception 'Lab not found'; end if;
  if v_n = 0 then raise exception 'Select at least one sample'; end if;

  v_cost := v_n * v_price;
  if v_balance < v_cost then raise exception 'Insufficient balance'; end if;

  update labs set balance = balance - v_cost where id = p_lab;
  insert into batches (lab_id, price_per_report, created_by)
    values (p_lab, v_price, p_user) returning id into v_batch;
  insert into reports (lab_id, batch_id, sample_id, patient, requested_drugs, gvcf_url)
    select p_lab, v_batch, s->>'sampleId', s->'basicInfo', s->'requestedDrugs', s->>'gvcfUrl'
    from jsonb_array_elements(p_samples) s;
  insert into wallet_txns (lab_id, amount, kind, batch_id, note)
    values (p_lab, -v_cost, 'charge', v_batch, v_n || ' reports at ₹' || to_char(v_price, 'FM999,999,990'));
  return v_batch;
end $$;

-- Mark a sample failed and refund what it was charged.
create function public.fail_report(p_report uuid, p_reason text) returns void
language plpgsql security definer set search_path = public
as $$
declare r record;
begin
  update reports set status = 'failed', failure_reason = p_reason, updated_at = now()
   where id = p_report and status = 'processing'
   returning lab_id, batch_id, sample_id into r;
  if not found then return; end if;

  update labs l set balance = l.balance + b.price_per_report
    from batches b where b.id = r.batch_id and l.id = r.lab_id;
  insert into wallet_txns (lab_id, amount, kind, batch_id, note)
    select r.lab_id, b.price_per_report, 'refund', r.batch_id, 'Refund for failed sample ' || r.sample_id
    from batches b where b.id = r.batch_id;
end $$;

-- Admin top-up (until the payment gateway is in):
--   select add_funds('lab@example.com', 150000, 'NEFT UTR 1234');
create function public.add_funds(p_email text, p_amount numeric, p_note text default 'Top-up') returns numeric
language plpgsql security definer set search_path = public
as $$
declare v_lab uuid; v_balance numeric;
begin
  if p_amount = 0 then raise exception 'Amount must not be zero'; end if;
  update labs set balance = balance + p_amount where email = lower(p_email)
    returning id, balance into v_lab, v_balance;
  if not found then raise exception 'No lab with email %', p_email; end if;
  insert into wallet_txns (lab_id, amount, kind, note)
    values (v_lab, p_amount, case when p_amount > 0 then 'topup' else 'adjustment' end, p_note);
  return v_balance;
end $$;

-- ---------- grants ----------
-- Explicit, because newer Supabase projects no longer expose public tables to the API by default.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to service_role;

revoke execute on function public.submit_batch, public.fail_report, public.add_funds, public.claim_lab
  from public, anon, authenticated;
grant execute on function public.submit_batch, public.fail_report, public.add_funds to service_role;
