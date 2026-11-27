# PGx Engine

Lab portal for the PGx pipeline. Labs pull samples from their LIMS, run them through the
pipeline in batches (paid from a prepaid wallet), review and e-sign the reports, then export the
signed PDFs back to their LIMS.

Next.js 16 (App Router) + Supabase (Postgres, Auth). Payments, the real LIMS API and the real
pipeline API are not wired yet; mocks stand in for them (see "Plugging in the real services").

## Run locally

```bash
npm install
supabase start          # local Postgres, Auth and Storage on ports 554xx (see supabase/config.toml)
cp .env.example .env.local   # fill from `supabase status -o env` (API_URL, PUBLISHABLE_KEY, SECRET_KEY)
npm run dev
```

The seed onboards one lab, `demo@pgxengine.test`, with ₹1,50,000. Open `/login`, choose
**Create your account**, and use that email (the local test password is noted in `supabase/seed.sql`).

Checks: `supabase test db` runs the wallet rules (`supabase/tests/wallet.test.sql`).

## Environment

| Variable | Where it comes from |
| --- | --- |
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_PUBLISHABLE_KEY` | same page (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | same page (`sb_secret_…`). Server only. |
| `PIPELINE_API_URL` | the pipeline's entry point (Cloud Run); unset = mock pipeline. For now the portal calls it, and reads the `pgx-engine-data` bucket, with this computer's `gcloud` sign-in, so leave it unset on Vercel until the pipeline sign-in is settled |

None of these are exposed to the browser; the browser only talks to this app.

## Deploy (Vercel + hosted Supabase)

1. **Database**: create the tables in the hosted project (asks for its database password; the
   seed is local only and isn't applied):
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
2. **Supabase → Authentication**: set the Site URL to the portal's address. Sign-up sends a
   confirmation email; Supabase's built-in mailer only reaches the project's own team, so either
   add your own SMTP there or turn off "Confirm email" (only emails in `labs` can sign up either way).
3. **Onboard labs** with the SQL below.
4. **Vercel**: import the repo and add `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and
   `SUPABASE_SECRET_KEY`. Leave `PIPELINE_API_URL` out for now (see above), so the mock pipeline
   runs. Set the Functions region to the Supabase project's region (Mumbai is `bom1`).

## Running the service (admin, from the Supabase SQL editor)

```sql
-- Onboard a lab. Only emails listed here can create an account.
insert into labs (email, name, price_per_report) values ('reports@lab.example', 'Lab name', 1500);

-- Change a lab's price (applies to batches submitted after the change).
update labs set price_per_report = 1200 where email = 'reports@lab.example';

-- Add funds until the payment gateway is in (negative amount = correction).
select add_funds('reports@lab.example', 150000, 'NEFT UTR 1234');
```

## How it fits together

- **Accounts**: email + password only. A database trigger refuses sign-up for emails not in `labs`.
- **Wallet**: `submit_batch()` checks the balance, charges `samples × price` and creates the
  batch in one transaction. `fail_report()` marks a sample failed and refunds it once. Every
  pipeline error is on our side (the pipeline writes lab-side problems such as low quality into
  the report), so the portal quietly re-runs the sample, up to 3 runs in all. Only after the 3rd
  does it fail: it is refunded and the lab is told we're working on it.
  Every movement is a row in `wallet_txns`.
- **About and policy pages** (`src/app/(info)`, public): About, Contact, Privacy, Refund and
  return, Disclaimer. Company details and a few business decisions are `[placeholders]`: fill them
  in `src/lib/company.ts` and in the bracketed lines of the pages, and have them reviewed before go-live.
- **Access**: lab users can only read their own rows (row-level security). All writes run on the
  server with the secret key, scoped to the signed-in lab.
- **Prices** appear only on the Settings page. Lab staff elsewhere see sample counts, never money;
  the sidebar warns when the balance drops below ₹20,000 (`src/app/(app)/layout.tsx`).
- **Signatures**: stored per lab, one default per line ("Analysed by", "Reviewed and approved by").
  Signing copies the signature into the report row, so deleting a signature later doesn't change
  signed reports. Signed reports are locked.
- **New batch** offers two sources. **Fetch from LIMS** lists samples waiting in the lab's LIMS
  (nothing is fetched until it's chosen). **Upload gVCF files** takes files from the lab's computer
  (up to 4 MB per batch for now, under Vercel's 4.5 MB request limit); staff set each sample's ID, genome build and drugs. Uploaded
  samples (`reports.source = 'upload'`) keep their gVCF in the `reports` bucket, get their patient
  details typed in on the review screen before signing, and are never exported to LIMS.
- Reports are signed one at a time on the review screen ("Sign and open next"); there is no
  sign-all.
- **Samples are known by their LIMS ID.** Lists show only the sample ID; the patient's name and
  details appear on the review screen and in the report.
- **The pipeline never sees who the patient is.** Per sample it gets the report's ID, the GVCF and
  the drug list (`submitToPipeline()` in `src/lib/pipeline.ts`). The portal fills the patient's LIMS details into the
  report's placeholders (below) when the report is shown, re-reading LIMS each time an unsigned
  report is opened.
- **Signing makes the PDF** (`src/lib/pdf.ts`, headless Chrome via puppeteer-core and `@sparticuz/chromium`, which also runs on Vercel) and keeps it in the
  private `reports` storage bucket. Download and Export always send that file. A report with an
  empty placeholder can't be signed.
- **Export**: the batch page (and the review screen after the last signature) sends signed PDFs
  of LIMS samples that LIMS doesn't have yet. Each report shows Exported or Export failed.

## Plugging in the real services

| What | Where | Now |
| --- | --- | --- |
| LIMS API 1: samples waiting | `src/lib/lims.ts` → `listLimsSamples()` | mock: always the next 3 samples not yet submitted, each using one of the three real Ion Torrent gVCFs in `src/lib/mock/gvcf/` (hg19) |
| LIMS API 2: one sample's details | `src/lib/lims.ts` → `getLimsSample()` | mock |
| LIMS API 3: export a signed PDF | `src/lib/lims.ts` → `exportToLims()` | mock: accepts everything |
| Pipeline submit | `src/lib/pipeline.ts` → `submitToPipeline()` | real when `PIPELINE_API_URL` is set: one pipeline batch per genome build (`pipeline_batch` on each report), all as the pipeline's `example-lab` |
| Pipeline results | `src/lib/pipeline.ts` → `checkPipeline()` | real: checks the pipeline's storage for `report.html` / `error.json` on page loads (at most every 15 s; a scheduled job once hosted). Mock without the URL: runs finish after 10–30 s |
| Report file | `src/lib/report.ts` → `reportHtml()` | the pipeline's own HTML, copied into the `reports` bucket; reports from before the real pipeline show the bundled sample |
| Payments | `src/app/(app)/settings/page.tsx` "Add funds" | disabled |

Each lab's LIMS API (formats, and which ID they use for a sample) is agreed when the lab is
onboarded. Ask that API 3 is safe to call twice for the same sample (a retry replaces the PDF).

### Report placeholders (as the pipeline makes them)

The pipeline's `report.html` has no patient details. Each detail is a placeholder span, mostly
inside the report's `report-flow` JSON, which the portal replaces with the value (text only,
HTML-escaped):

```html
<span class="phd">[name]</span>   <span class="phd">[basicInfo.specimen.issuedDate]</span>
```

The name inside the brackets (or the last part of a `basicInfo.…` path) is looked up in the LIMS
details: `name`, `age`, `sex`, `patientId`, `ancestry`, `sampleId` (the LIMS sample ID), `type`,
`collectedDate`, `receivedDate`, `clinician`, `facility`, `indication`. `issuedDate` is the signing
date. A placeholder LIMS has no value for blocks signing. Signature lines are
`<div class="line">[e-signature]</div>` followed by the name and role spans, in the order
Analysed by, then Reviewed and approved by. The report lays itself out once
`document.fonts.ready` resolves, which is when the PDF is printed.
