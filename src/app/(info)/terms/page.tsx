import Link from "next/link";
import { COMPANY } from "@/lib/company";

export const metadata = { title: "Terms and conditions" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms and conditions</h1>
      <p className="updated">Last updated {COMPANY.updated}</p>
      <p className="lead">
        These terms apply to every lab that uses PGx Engine, the pharmacogenomic reporting service run by {COMPANY.name}{" "}
        (“we”, “us”). By using the portal, your lab agrees to them, together with your lab’s agreement with us.
      </p>

      <h2>Who can use PGx Engine</h2>
      <p>
        PGx Engine is for clinical laboratories that have an agreement with us. We create each lab’s account; there is no
        public sign-up. Keep your password private. Your lab is responsible for everything done with its account, so tell
        us straight away if you think someone else has used it.
      </p>

      <h2>What we provide</h2>
      <p>
        From the genetic data your lab submits (a gVCF file for each sample) and the drugs you choose, we produce a
        pharmacogenomic report. Your lab reviews and signs each report in the portal, then downloads it or sends it to
        its LIMS. We aim to keep the portal available at all times, but it may sometimes be unavailable for maintenance or
        for reasons outside our control.
      </p>

      <h2>Your lab’s responsibilities</h2>
      <ul>
        <li>Collect samples and patient data lawfully, with the patient’s consent where the law requires it.</li>
        <li>Make sure what you submit is right: the sample ID, its genome build, its gVCF file and the drug list.</li>
        <li>Have a qualified professional review each report before signing it, and before it’s used in patient care.</li>
        <li>Don’t share your account, misuse the portal, try to get round its security, or upload anything harmful.</li>
      </ul>

      <h2>Reports are for qualified professionals</h2>
      <p>
        Reports support, and don’t replace, clinical judgement. Read the <Link href="/disclaimer">disclaimer</Link> for
        what reports can and can’t tell you.
      </p>

      <h2>Prices and payment</h2>
      <p>
        Your lab pays the price per report set in its agreement with us, from a prepaid balance that the portal
        shows as credits: one credit is one report. Each
        sample is charged when you submit a batch. If a report fails on our side, its charge is refunded, as set out in
        the <Link href="/refunds">refund and return policy</Link>. Prices are exclusive of GST. When you buy credits, GST at 18% and the payment
        gateway’s fee are added to the amount you pay, and shown before you pay.
      </p>

      <h2>Your data</h2>
      <p>
        We process patient data only to make your lab’s reports, as described in the{" "}
        <Link href="/privacy">privacy policy</Link>. Our analysis pipeline never receives patients’ names or other
        details: the portal adds them to the report itself.
      </p>

      <h2>Ownership</h2>
      <p>
        The portal, the pipeline and the way reports are put together belong to us. Your lab may use, store and share its
        reports for patient care and for its own records.
      </p>

      <h2>Liability</h2>
      <p>
        We make reports with care, from the data your lab provides. To the extent the law allows, we aren’t liable for
        clinical decisions made with a report, and our total liability to your lab is limited to the amount it paid us
        in the month before the claim.
      </p>

      <h2>Suspending or ending access</h2>
      <p>
        We may suspend an account that breaks these terms or puts the service or patients’ data at risk. Either side can
        end the agreement as it sets out. Your lab’s signed reports stay available to download afterwards.
      </p>

      <h2>Changes to these terms</h2>
      <p>We may update these terms. We’ll tell labs about important changes before they apply.</p>

      <h2>Law and disputes</h2>
      <p>These terms are governed by the laws of India. The courts of Hyderabad, Telangana have jurisdiction over any dispute.</p>

      <p className="mt-8">
        Questions about these terms? Write to <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> or see{" "}
        <Link href="/contact">Contact</Link>.
      </p>
    </>
  );
}
