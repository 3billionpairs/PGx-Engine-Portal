import { COMPANY } from "@/lib/company";

export const metadata = { title: "Disclaimer" };

export default function DisclaimerPage() {
  return (
    <>
      <h1>Disclaimer</h1>
      <p className="updated">Last updated {COMPANY.updated}</p>
      <p className="lead">
        PGx Engine reports help qualified healthcare professionals choose and dose medicines. They are one input to a
        clinical decision, not the decision itself.
      </p>

      <h2>For healthcare professionals</h2>
      <p>
        Reports are meant to be read by qualified healthcare professionals alongside the patient’s full clinical picture.
        Medicines should not be started, stopped or changed on pharmacogenomic results alone.
      </p>

      <h2>What a report covers</h2>
      <ul>
        <li>Only the genes and variants the test covers. A result that finds nothing doesn’t rule out other genetic effects.</li>
        <li>Genes are one factor among many. Other medicines, kidney and liver function, age and other conditions also affect how a patient responds.</li>
        <li>Guidance reflects the published sources available on the report’s date, and may change as evidence grows.</li>
      </ul>

      <h2>The lab’s data</h2>
      <p>
        Results depend on the quality of the sample and its sequencing, and on the details the lab holds in its LIMS. The
        lab is responsible for both.
      </p>

      <h2>Who releases a report</h2>
      <p>
        Every report is reviewed and signed by the lab’s own qualified staff, who are responsible for releasing it to the
        clinician.
      </p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, {COMPANY.name} is not liable for clinical decisions made using a report. [Any further
        limits agreed in your lab’s agreement with us.]
      </p>
    </>
  );
}
