import Link from "next/link";
import { COMPANY } from "@/lib/company";

export const metadata = { title: "Shipping and delivery policy" };

export default function ShippingPage() {
  return (
    <>
      <h1>Shipping and delivery policy</h1>
      <p className="updated">Last updated {COMPANY.updated}</p>
      <p className="lead">
        PGx Engine is an online service. Nothing physical is shipped: reports are delivered electronically, in the
        portal, to the lab that ordered them.
      </p>

      <h2>No shipping</h2>
      <p>
        We don’t ship goods, and samples are never sent to us: your lab sends its genetic data (gVCF files) through the
        portal. There are no shipping or delivery charges.
      </p>

      <h2>How reports are delivered</h2>
      <ol>
        <li>Your lab submits a batch of samples in the portal, from its LIMS or by uploading gVCF files.</li>
        <li>When a report is ready, it appears in the portal for your lab to review.</li>
        <li>
          After your lab signs it, the report is available as a PDF to download at any time, and LIMS samples can be sent
          straight to your LIMS.
        </li>
      </ol>
      <p>Reports are delivered only to your lab’s account. We don’t send them by email or post.</p>

      <h2>Delivery time</h2>
      <p>
        Most reports are ready [within N hours] of submitting the batch. If a report takes longer, the portal shows it as
        still processing; if it can’t be made, the portal tells you and the charge is refunded, as set out in the{" "}
        <Link href="/refunds">refund and return policy</Link>.
      </p>

      <h2>Adding funds</h2>
      <p>
        Money your lab adds to its balance appears in the portal as soon as the payment succeeds. If it doesn’t appear
        within [N hours], contact us with the payment reference.
      </p>

      <h2>Questions</h2>
      <p>
        Write to <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> or call {COMPANY.phone}. See also{" "}
        <Link href="/contact">Contact</Link>.
      </p>
    </>
  );
}
