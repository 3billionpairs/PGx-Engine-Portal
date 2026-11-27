-- The pipeline takes one genome build per batch, so a portal batch holding hg19 and hg38 samples
-- goes to it as two pipeline batches. Each report keeps the one it went in: its result appears there.
alter table public.reports add column pipeline_batch uuid;
