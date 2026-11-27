-- A sample comes from the lab's LIMS or is uploaded by hand as a gVCF. Uploaded samples have no
-- LIMS record: staff type their details before signing, and they aren't exported to LIMS.
alter table public.reports
  add column source text not null default 'lims' check (source in ('lims', 'upload'));

create or replace view public.batch_summary with (security_invoker = true) as
select b.*,
  count(r.id)::int                                   as total,
  count(r.id) filter (where r.status = 'processing')::int as processing,
  count(r.id) filter (where r.status = 'ready')::int      as ready,
  count(r.id) filter (where r.status = 'signed')::int     as signed,
  count(r.id) filter (where r.status = 'failed')::int     as failed,
  count(r.id) filter (where r.exported_at is not null)::int as exported,
  count(r.id) filter (where r.status = 'signed' and r.source = 'lims' and r.exported_at is null)::int as to_export
from public.batches b
left join public.reports r on r.batch_id = b.id
group by b.id;

-- As before, plus each sample's source ('lims' when not given).
create or replace function public.submit_batch(p_lab uuid, p_user text, p_samples jsonb) returns uuid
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
  insert into reports (lab_id, batch_id, sample_id, patient, requested_drugs, gvcf_url, source)
    select p_lab, v_batch, s->>'sampleId', s->'basicInfo', s->'requestedDrugs', s->>'gvcfUrl', coalesce(s->>'source', 'lims')
    from jsonb_array_elements(p_samples) s;
  insert into wallet_txns (lab_id, amount, kind, batch_id, note)
    values (p_lab, -v_cost, 'charge', v_batch, v_n || ' reports at ₹' || to_char(v_price, 'FM999,999,990'));
  return v_batch;
end $$;
