-- Local development only: one onboarded lab with ₹1,50,000 in its wallet.
-- Create its login at /login → "Create account" with demo@pgxengine.test
-- and the local test password  pgx-demo-local-2026
insert into public.labs (email, name) values ('demo@pgxengine.test', 'Sample Genomics Laboratory');
select public.add_funds('demo@pgxengine.test', 150000, 'Opening balance');
