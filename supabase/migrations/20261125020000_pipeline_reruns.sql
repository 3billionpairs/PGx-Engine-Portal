-- Every pipeline error is on our side, so the portal quietly runs a sample again, up to 3 runs in
-- all, before failing it (which refunds it). A re-run goes alone, so it needs the sample's build.
alter table public.reports
  add column runs     smallint not null default 1,
  add column assembly text check (assembly in ('hg19', 'hg38'));
