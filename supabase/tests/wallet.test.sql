-- Wallet rules: run with `supabase test db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into labs (email, name, price_per_report) values ('t@lab.test', 'Test lab', 1000);
create temp table s as select
  '[{"sampleId":"a","gvcfUrl":"x","basicInfo":{},"requestedDrugs":[]}]'::jsonb as one,
  '[{"sampleId":"a","gvcfUrl":"x","basicInfo":{},"requestedDrugs":[]},{"sampleId":"b","gvcfUrl":"x","basicInfo":{},"requestedDrugs":[]}]'::jsonb as two,
  '[{"sampleId":"c","gvcfUrl":"x","basicInfo":{},"requestedDrugs":[]},{"sampleId":"d","gvcfUrl":"x","basicInfo":{},"requestedDrugs":[]},{"sampleId":"e","gvcfUrl":"x","basicInfo":{},"requestedDrugs":[]}]'::jsonb as three;
create function pg_temp.bal() returns numeric language sql as $$ select balance from labs where email = 't@lab.test' $$;
create function pg_temp.lab() returns uuid language sql as $$ select id from labs where email = 't@lab.test' $$;

select is(add_funds('t@lab.test', 2500), 2500.00, 'top-up credits the wallet');

select throws_ok($$ select submit_batch(pg_temp.lab(), 'u', (select three from s)) $$,
  'P0001', 'Insufficient balance', 'a batch the balance cannot cover is refused');
select is(pg_temp.bal(), 2500.00, 'a refused batch charges nothing');

select lives_ok($$ select submit_batch(pg_temp.lab(), 'u', (select two from s)) $$, 'a covered batch goes through');
select is(pg_temp.bal(), 500.00, 'charged once per report');

select add_funds('t@lab.test', 1000);
select throws_ok($$ select submit_batch(pg_temp.lab(), 'u', (select one from s)) $$,
  '23505', null, 'a sample already in flight cannot be charged again');
select is(pg_temp.bal(), 1500.00, 'the duplicate attempt charges nothing');

select fail_report((select id from reports where lab_id = pg_temp.lab() and sample_id = 'a'), 'bad gvcf');
select is(pg_temp.bal(), 2500.00, 'a failed sample is refunded');
select fail_report((select id from reports where lab_id = pg_temp.lab() and sample_id = 'a'), 'bad gvcf');
select is(pg_temp.bal(), 2500.00, 'failing it twice refunds once');

select lives_ok($$ select submit_batch(pg_temp.lab(), 'u', (select one from s)) $$, 'a failed sample can be resubmitted');

insert into payments (order_id, lab_id, amount, gst) values ('order_t', pg_temp.lab(), 1000, 180);
select is(payment_received('order_t', 'pay_t'), 1000.00, 'a paid order credits its amount, not the GST');
select is(pg_temp.bal(), 2500.00, 'the balance goes up by it');
select is(payment_received('order_t', 'pay_t'), null, 'the checkout callback and the webhook credit it only once');
select is(payment_received('order_x', 'pay_x'), null, 'an order we never made credits nothing');

select * from finish();
rollback;
