-- Payments are live, so the shared test account for Razorpay's review is gone: its sign-in is
-- blocked and its lab is now an ordinary (closed) client.
alter table public.labs drop column is_demo;
