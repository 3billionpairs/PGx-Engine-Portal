import Link from "next/link";
import { COMPANY } from "@/lib/company";

export const metadata = { title: "Refund and return policy" };

export default function RefundsPage() {
  return (
    <>
      <h1>Refund and return policy</h1>
      <p className="updated">Last updated {COMPANY.updated}</p>
      <p className="lead">
        Labs pay for PGx Engine reports from a prepaid balance. This page explains when you’re charged and when you get
        your money back.
      </p>

      <h2>When you’re charged</h2>
      <p>
        Each report costs the price set in your lab’s agreement with us; you can see it under Settings in the portal.
        When you submit a batch, the price of each sample in it is taken from your balance.
      </p>

      <h2>When a report fails on our side</h2>
      <p>
        If our pipeline runs into an error with a sample, we run it again automatically. If it still can’t make the report
        after three attempts, the charge for that sample goes back to your balance straight away, the portal tells you,
        and we look into the problem.
      </p>

      <h2>Problems with the sample</h2>
      <p>
        If the sample’s data has a problem on the lab’s side, such as low sequencing quality, the report is still made,
        and the problem is described in the report. Such reports are charged as usual.
      </p>

      <h2>Cancelling a batch</h2>
      <p>A batch starts as soon as you submit it, so it can’t be cancelled afterwards.</p>

      <h2>Money left in your balance</h2>
      <p>Money added to your lab’s balance isn’t refundable, including when your lab’s agreement ends. It can be used only for reports.</p>

      <h2>Payment mistakes</h2>
      <p>
        If you were charged twice or by mistake when adding money, write to us straight away at{" "}
        <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>, with the payment reference. Once we confirm the mistake,
        we refund it to the original payment method within 7 days.
      </p>

      <h2>Returns</h2>
      <p>PGx Engine is an online service. Nothing is shipped, so there’s nothing to return.</p>

      <p className="mt-8">Questions about a charge? See <Link href="/contact">Contact</Link>.</p>
    </>
  );
}
