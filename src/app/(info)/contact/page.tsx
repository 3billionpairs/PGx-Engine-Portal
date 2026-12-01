import { COMPANY } from "@/lib/company";

export const metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <>
      <h1>Contact us</h1>
      <p className="lead">For help with the portal, your lab’s account, its balance or a report, write to us or call.</p>

      <dl className="mt-6 grid gap-x-8 gap-y-3 rounded border border-rule-2 p-5 sm:grid-cols-[auto_1fr]">
        <dt className="font-semibold">Email</dt>
        <dd><a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a></dd>
        <dt className="font-semibold">Phone</dt>
        <dd>{COMPANY.phone}</dd>
        <dt className="font-semibold">Hours</dt>
        <dd>{COMPANY.hours}</dd>
        <dt className="font-semibold">Address</dt>
        <dd>{COMPANY.name}, {COMPANY.address}</dd>
      </dl>

      <h2>If you’re a patient</h2>
      <p>
        Please contact the lab or the clinician who ordered your test. Your lab holds your details and your report, and
        can answer questions about it. We help labs with any request about data we process for them.
      </p>

      <h2>Privacy questions and complaints</h2>
      <p>
        Write to our grievance officer{COMPANY.grievanceOfficer && `, ${COMPANY.grievanceOfficer},`} at{" "}
        <a href={`mailto:${COMPANY.grievanceEmail}`}>{COMPANY.grievanceEmail}</a>, about how we handle personal data.
      </p>
    </>
  );
}
