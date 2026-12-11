# PGx Engine

Lab portal for the PGx pipeline. Labs pull samples from their LIMS, run them through the
pipeline in batches (paid from a prepaid wallet), review and e-sign the reports, then export the
signed PDFs back to their LIMS.

Next.js 16 (App Router) + Supabase (Postgres, Auth), with the GCP pipeline and Razorpay. The labs'
LIMS APIs are not wired yet; a demo LIMS stands in (see "Plugging in the real services").

## Run locally

```bash
npm install
supabase start          # local Postgres, Auth and Storage on ports 554xx (see supabase/config.toml)
cp .env.example .env.local   # fill from `supabase status -o env` (API_URL, PUBLISHABLE_KEY, SECRET_KEY)
npm run dev
```

Add `ADMIN_PASSWORD` to `.env.local`, open `/ops-pgx-3bp`, and add a client there; sign in at
`/login` with its email and the default password the admin portal shows.

Checks: `supabase test db` runs the wallet rules (`supabase/tests/wallet.test.sql`).

## Environment

| Variable | Where it comes from |
| --- | --- |
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_PUBLISHABLE_KEY` | same page (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | same page (`sb_secret_…`). Server only. |
| `PIPELINE_API_URL` | the pipeline's entry point, `https://pgx-entry-point-service-527347938351.asia-south1.run.app`. Unset = batches are refused |
| `GOOGLE_SERVICE_ACCOUNT_KEY` | the JSON key of a service account allowed to invoke that Cloud Run service and read the `pgx-engine-data` bucket. Unset = this computer's `gcloud` sign-in (local work) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay → API keys, and the secret of the webhook to `<site>/api/razorpay` (event `order.paid`). Unset = Add funds says online payment is being set up |
| `ADMIN_PASSWORD` | the admin portal's password (unset = the portal stays shut). Changing it signs admins out |
| `RESEND_API_KEY` | Resend (resend.com) key for alert emails to admin@3billionpairs.com; the domain must be verified there. Unset = alerts are only logged |

None of these are exposed to the browser. The browser talks to this app, and uploads gVCFs
straight to Supabase Storage through one-time links the app hands out.

## Deploy (Vercel + hosted Supabase)

1. **Database**: `npx supabase db push` (after `supabase login` and `supabase link`) creates the
   tables. The seed is local only.
2. **Supabase → Authentication → Sign In / Providers**: turn off **Allow new users to sign up**
   (accounts come from the admin portal). Keep the **Email** provider on: turning it off stops
   sign-in too.
3. **Vercel**: import the repo, add the variables above, and set the Functions region to the
   Supabase project's (Mumbai is `bom1`).
4. **Clients**: add them in the admin portal.

## Admin portal (`/ops-pgx-3bp`)

Linked from nowhere; its password is `ADMIN_PASSWORD`. Five wrong passwords from one address lock
it for 15 minutes, and a sign-in lasts 8 hours. It shows password requests and failed samples
(last 30 days), lists clients, adds a client (with its account, default password and opening
balance), and per client: issue a new default password, add funds or a correction, change the
name or price, and see batches and transactions.

The shared test account (`labs.is_demo`, for Razorpay's review) is an ordinary client marked in
SQL: `update labs set is_demo = true, must_set_password = false where email = '…'`. Its password
can't be changed, and the sign-in page shows its email and password while it exists. Remove it,
and the notice in `src/app/login/page.tsx`, when payments are live.

## How it fits together

- **Accounts**: email + password, created only in the admin portal (sign-up is off, and a
  database trigger refuses accounts for emails not in `labs`). A lab's first password is a
  default one from the admin: it works for 7 days, and signing in with it leads to "Create your
  password" before anything else (`getLab()` in `src/lib/db.ts`). "Forgot password" flags the lab
  for the admin and emails the team; the admin issues a new default password, which replaces the
  old one. Labs can change their password from Settings.
- **Alerts** (`src/lib/notify.ts`) go to admin@3billionpairs.com: every error from the real
  pipeline (re-run or final failure) and each new password request. support@ is the address
  labs see.
- **Wallet**: `submit_batch()` checks the balance, charges `samples × price` and creates the
  batch in one transaction. `fail_report()` marks a sample failed and refunds it once. Every
  pipeline error is on our side (the pipeline writes lab-side problems such as low quality into
  the report), so the portal quietly re-runs the sample, up to 3 runs in all. Only after the 3rd
  does it fail: it is refunded and the lab is told we're working on it.
  Every movement is a row in `wallet_txns`.
- **About and policy pages** (`src/app/(info)`, public): About, Contact, Terms and conditions,
  Privacy, Refund and return, Shipping and delivery, Disclaimer. Company details and a few business decisions are `[placeholders]`: fill them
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
  (up to 50 MB a file, Supabase Free's limit; the browser uploads them straight to storage, since
  Vercel refuses requests over 4.5 MB); staff set each sample's ID, genome build and drugs. Uploaded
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
| Pipeline results | `src/lib/pipeline.ts` → `checkPipeline()` | checks the pipeline's storage for `report.html` / `error.json` on page loads (at most every 15 s per lab) |
| Report file | `src/lib/report.ts` → `reportHtml()` | the pipeline's own HTML, copied into the `reports` bucket |
| Payments | `src/components/add-funds.tsx`, `src/lib/razorpay.ts`, `src/app/api/razorpay` | Razorpay Checkout, with the webhook as backup |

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
