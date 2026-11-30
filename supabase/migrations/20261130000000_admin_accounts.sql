-- Labs no longer sign up. The admin portal creates each lab's account with a default password,
-- which works until the lab chooses its own; "Forgot password" asks the admin for a new one.
alter table public.labs
  add column must_set_password boolean not null default false, -- signed in with a default password
  add column password_help_at  timestamptz,                    -- asked for a new password; cleared when one is issued
  add column is_demo           boolean not null default false; -- the shared test account: its password stays fixed

-- Failed admin sign-ins, for the lockout (5 from one address in 15 minutes). Server code only.
create table public.admin_attempts (
  ip text not null,
  at timestamptz not null default now()
);
create index on public.admin_attempts (ip, at);
alter table public.admin_attempts enable row level security;
revoke all on public.admin_attempts from anon, authenticated;
grant all on public.admin_attempts to service_role;

-- Only signed-in users' row-level checks need it.
revoke execute on function public.my_lab_id from public, anon;
grant execute on function public.my_lab_id to authenticated;
