-- Signing freezes each report as a PDF; the lab then exports the PDFs back to its LIMS.
alter table public.reports
  add column pdf_path     text,         -- object in the private 'reports' storage bucket
  add column exported_at  timestamptz,  -- when LIMS accepted the PDF
  add column export_error text;         -- why the last export failed; cleared on success

create or replace view public.batch_summary with (security_invoker = true) as
select b.*,
  count(r.id)::int                                   as total,
  count(r.id) filter (where r.status = 'processing')::int as processing,
  count(r.id) filter (where r.status = 'ready')::int      as ready,
  count(r.id) filter (where r.status = 'signed')::int     as signed,
  count(r.id) filter (where r.status = 'failed')::int     as failed,
  count(r.id) filter (where r.exported_at is not null)::int as exported
from public.batches b
left join public.reports r on r.batch_id = b.id
group by b.id;

-- Only server code (secret key) reads or writes it; users download through the portal.
insert into storage.buckets (id, name, public) values ('reports', 'reports', false)
on conflict (id) do nothing;
