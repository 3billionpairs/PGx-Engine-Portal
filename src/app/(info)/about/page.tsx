import Link from "next/link";
import { COMPANY } from "@/lib/company";

export const metadata = { title: "About" };

export default function AboutPage() {
  return (
    <>
      <h1>About PGx Engine</h1>
      <p className="lead">
        PGx Engine turns a lab’s sequencing data into pharmacogenomic reports: which medicines may work differently for a
        patient because of their genes, and what published guidelines suggest.
      </p>

      <h2>Who it’s for</h2>
      <p>
        Clinical labs that want pharmacogenomic reports their own scientists review and sign. Lab staff use the portal;
        clinicians and patients receive the signed reports through the lab.
      </p>

      <h2>How it works</h2>
      <ol>
        <li>Lab staff choose samples waiting in the lab’s LIMS and submit them as a batch.</li>
        <li>Our pipeline analyses each sample’s genetic data (a gVCF file) for the medicines the clinician asked about.</li>
        <li>The lab’s scientists review each report in the portal and sign it electronically.</li>
        <li>The signed reports go back to the lab’s LIMS as PDFs.</li>
      </ol>

      <h2>Patient privacy</h2>
      <p>
        The analysis never sees who the patient is. It receives only a sample code, the genetic file and the list of
        medicines. The patient’s details are added to the report inside the portal, where only the lab’s own staff can
        see them. Read more in our <Link href="/privacy">privacy policy</Link>.
      </p>

      <h2>Pricing</h2>
      <p>
        Labs pay per report from a prepaid balance, at the price set in their agreement with us. See the{" "}
        <Link href="/refunds">refund and return policy</Link> for when a charge is refunded.
      </p>

      <h2>Who we are</h2>
      <p>
        PGx Engine is run by {COMPANY.name}, {COMPANY.address}. To get in touch, see <Link href="/contact">Contact</Link>.
      </p>
    </>
  );
}
