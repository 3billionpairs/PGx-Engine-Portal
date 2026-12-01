import Link from "next/link";
import { COMPANY } from "@/lib/company";

export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="updated">Last updated {COMPANY.updated}</p>
      <p className="lead">
        PGx Engine handles patients’ health and genetic data on behalf of clinical labs. This page explains what we hold,
        why, where it’s kept and who can see it.
      </p>

      <h2>Who is responsible</h2>
      <p>
        PGx Engine is run by {COMPANY.name}. For patient data, the lab that sends a sample decides why and how it’s
        processed: under India’s Digital Personal Data Protection Act, 2023, the lab is the Data Fiduciary and we are its
        Data Processor, acting only on its instructions. For the accounts of lab staff who use the portal, we are
        responsible for that data ourselves.
      </p>

      <h2>What we hold</h2>
      <ul>
        <li><strong>Lab accounts:</strong> the lab’s name, its registered email address, its password (stored only as a secure hash by our sign-in provider) and its balance and transactions.</li>
        <li><strong>Signatures:</strong> the name, designation and signature image that lab staff save to sign reports.</li>
        <li><strong>Patient and sample details</strong>, read from the lab’s LIMS: sample ID, name, age, sex, patient ID, ancestry, specimen type and dates, ordering clinician, facility, reason for testing, and the medicines asked about.</li>
        <li><strong>Genetic data:</strong> each sample’s gVCF file.</li>
        <li><strong>Reports:</strong> each report and its signed PDF.</li>
      </ul>

      <h2>How we use it</h2>
      <p>
        Only to make, sign, store and return reports for the lab, to keep the lab’s balance, and to give the lab support.
        We don’t sell data, show advertising or use third-party trackers.
      </p>

      <h2>Patient identity stays out of the analysis</h2>
      <p>
        Our analysis pipeline receives only an internal sample code, the genetic file and the list of medicines. It never
        receives a patient’s name or other identifying details. Those are added to the report inside the portal, and only
        the lab’s own staff can see them.
      </p>

      <h2>Where it’s kept</h2>
      <ul>
        <li>Portal data (accounts, patient and sample details, reports and PDFs) is stored with our database provider, Supabase, in {COMPANY.dataRegion}.</li>
        <li>The analysis runs on Google Cloud in Mumbai, India.</li>
      </ul>

      <h2>How we protect it</h2>
      <ul>
        <li>Data travels encrypted (HTTPS).</li>
        <li>Each lab’s staff can see only their own lab’s samples and reports.</li>
        <li>Reports, PDFs and genetic files are kept in private storage, never at public links.</li>
        <li>A signed report is locked: it can’t be changed afterwards.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        We keep a lab’s reports and patient details while its agreement lasts, and afterwards too, so the lab can still
        download its signed reports. A lab can ask us in writing to delete them.
      </p>

      <h2>Your rights</h2>
      <p>
        Lab staff can ask us to see, correct or delete their account data by writing to{" "}
        <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>. Patients should contact the lab that ran their test; the
        lab answers their requests, and we help the lab do so. You can raise a complaint with our grievance officer{COMPANY.grievanceOfficer && `, ${COMPANY.grievanceOfficer},`} at <a href={`mailto:${COMPANY.grievanceEmail}`}>{COMPANY.grievanceEmail}</a>, and
        with the Data Protection Board of India.
      </p>

      <h2>Cookies</h2>
      <p>The portal uses only the cookies it needs to keep you signed in. It doesn’t use analytics or advertising cookies.</p>

      <h2>Changes to this policy</h2>
      <p>
        When we change this policy we update the date at the top of this page. Questions? See{" "}
        <Link href="/contact">Contact</Link>.
      </p>
    </>
  );
}
