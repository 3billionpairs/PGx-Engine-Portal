-- The lab's billing phone, set by the admin and filled in at Razorpay's checkout with its email.
alter table public.labs add column phone text;
