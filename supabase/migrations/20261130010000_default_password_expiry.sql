-- A default password from the admin works for 7 days, or until the lab chooses its own.
alter table public.labs add column password_issued_at timestamptz;
