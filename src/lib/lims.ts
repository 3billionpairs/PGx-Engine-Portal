import { readFile } from "node:fs/promises";
import path from "node:path";
import golden from "./mock/basicInfo.json";
import catalog from "./mock/requestedDrugs.json";
import { adminDb, type Lab } from "./db";

export type Drug = { id: string; name: string };
export type Assembly = "hg19" | "hg38";
export type BasicInfo = typeof golden;
/** The drugs the pipeline reports on; staff choose from these for an uploaded sample. */
export const DRUGS: Drug[] = catalog.requestedDrugs;
/** Details for an uploaded sample: empty until staff fill them in before signing. */
export const blankDetails = (sampleId: string): BasicInfo => ({
  patient: { name: "", patientId: "", age: "", sex: "", ancestry: "" },
  specimen: { sampleId, type: "", collectedDate: "", receivedDate: "", issuedDate: "" },
  order: { clinician: "", facility: "", indication: "" },
});
/** API 1 row: enough to choose samples, nothing that identifies the patient. */
export type LimsListing = { sampleId: string; specimenType: string; receivedDate: string; assembly: Assembly };
/** API 2: one sample in full. The portal downloads the GVCF and passes it on to the pipeline. */
export type LimsSample = { sampleId: string; gvcfUrl: string; basicInfo: BasicInfo; requestedDrugs: Drug[] };

// ponytail: mocks until each lab's LIMS API is agreed (formats differ per lab). Each function
// becomes one fetch(lab's LIMS URL, { headers: { Authorization } }) mapped into these types.

/** API 1: samples waiting for PGx in the lab's LIMS. */
export async function listLimsSamples(lab: Lab): Promise<LimsListing[]> {
  // The mock has 3 samples waiting at a time, one per bundled GVCF: the next numbers this lab
  // hasn't sent to the pipeline.
  // Failed samples stay listed, as a real LIMS would (they're still untested).
  const { data } = await adminDb().from("reports").select("sample_id").eq("lab_id", lab.id).neq("status", "failed");
  const sent = new Set(data?.map((r) => r.sample_id));
  const out: LimsListing[] = [];
  for (let n = FIRST; out.length < GVCFS.length; n++) {
    if (sent.has(sampleId(n))) continue;
    const { specimen } = mockSample(n).basicInfo;
    out.push({ sampleId: specimen.sampleId, specimenType: specimen.type, receivedDate: specimen.receivedDate, assembly: "hg19" }); // all three bundled files are hg19
  }
  return out;
}

/** API 2: one sample's patient, specimen and order details, requested drugs and GVCF link. */
export async function getLimsSample(lab: Lab, id: string): Promise<LimsSample> {
  const n = Number(/^PGX-26-(\d{4})$/.exec(id)?.[1]);
  if (!n) throw new Error(`LIMS has no sample ${id}`);
  return mockSample(n);
}

/** The sample's GVCF file, from the link API 2 gave. */
export async function downloadGvcf(url: string): Promise<Uint8Array> {
  // ponytail: mock reads the bundled file. Real: fetch(url) with the lab's LIMS credentials.
  const name = GVCFS.find((f) => url.endsWith(`/${f}`));
  if (!name) throw new Error(`LIMS has no GVCF at ${url}`);
  return readFile(path.join(process.cwd(), "src/lib/mock/gvcf", name));
}

/** API 3: hand a signed report's PDF back to LIMS, filed under its sample ID. */
export async function exportToLims(lab: Lab, sampleId: string, pdf: Uint8Array): Promise<void> {
  void [lab, sampleId, pdf]; // mock: LIMS accepts everything
}

const pick = (...names: string[]) =>
  names.map((n) => catalog.requestedDrugs.find((d) => d.name.toLowerCase() === n.toLowerCase())!);

// Until the lab's LIMS API is ready, every sample's GVCF is one of these real Ion Torrent files.
const GVCFS = ["TSVC_variants_IonXpress_094.genome.vcf", "TSVC_variants_IonXpress_095.genome.vcf", "TSVC_variants_IonXpress_096.genome.vcf"];
const FIRST = 411;
const sampleId = (n: number) => `PGX-26-${String(n).padStart(4, "0")}`;
const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);

const ROWS: [string, string, string, string, string, string, Drug[]][] = [
  // name, age, sex, clinician, facility, indication, drugs
  ["Aarav Mehta", "58", "Male", "Dr. R. Menon", "City Heart Institute", "Antiplatelet selection before PCI", pick("clopidogrel", "pantoprazole")],
  ["Priya Nair", "34", "Female", "Dr. S. Kapoor", "MindCare Clinic", "Antidepressant selection", pick("citalopram", "escitalopram", "sertraline", "amitriptyline")],
  ["Rohan Iyer", "9", "Male", "Dr. A. Bhat", "Children's Cancer Centre", "Thiopurine screening before ALL maintenance", pick("mercaptopurine", "thioguanine", "azathioprine")],
  ["Fatima Shaikh", "67", "Female", "Dr. R. Menon", "City Heart Institute", "Warfarin initiation", pick("warfarin", "acenocoumarol", "phenprocoumon")],
  ["Kavya Reddy", "45", "Female", "Dr. V. Rao", "Renal Transplant Unit", "Post-transplant immunosuppression", pick("tacrolimus", "voriconazole", "omeprazole")],
  ["Arjun Malhotra", "52", "Male", "Dr. P. Sen", "Oncology Centre", "Fluoropyrimidine chemotherapy planning", pick("capecitabine", "fluorouracil", "irinotecan")],
  ["Meera Krishnan", "29", "Female", "Dr. S. Kapoor", "MindCare Clinic", "Epilepsy: anticonvulsant dosing", pick("phenytoin", "fosphenytoin", "clobazam", "brivaracetam")],
  ["Sanjay Gupta", "61", "Male", "Dr. K. Joshi", "Metro Rheumatology", "Gout: starting allopurinol", pick("allopurinol", "celecoxib", "ibuprofen", "meloxicam")],
  ["Ananya Das", "38", "Female", "Dr. M. Thomas", "Infectious Disease Clinic", "Antiretroviral selection", pick("efavirenz", "atazanavir", "dolutegravir", "raltegravir")],
  ["Vikram Singh", "49", "Male", "Dr. R. Menon", "City Heart Institute", "Statin intolerance", pick("rosuvastatin", "fluvastatin")],
  ["Neha Kulkarni", "41", "Female", "Dr. P. Sen", "Oncology Centre", "Pre-emptive PGx panel", catalog.requestedDrugs],
  ["Imran Qureshi", "55", "Male", "Dr. A. Bhat", "Gastro Associates", "Reflux: PPI dosing", pick("omeprazole", "esomeprazole", "lansoprazole", "pantoprazole", "rabeprazole", "dexlansoprazole")],
  ["Lakshmi Pillai", "72", "Female", "Dr. V. Rao", "Geriatric Clinic", "Depression with neuropathic pain", pick("amitriptyline", "doxepin", "clomipramine", "imipramine", "trimipramine")],
];
const SURNAMES = ROWS.map((r) => r[0].split(" ")[1]);

function mockSample(n: number): LimsSample {
  const i = (n - FIRST) % ROWS.length, round = Math.floor((n - FIRST) / ROWS.length);
  const [fullName, age, sex, clinician, facility, indication, drugs] = ROWS[i];
  const id = sampleId(n);
  const collected = daysAgo(2 + (n % 4));
  return {
    sampleId: id,
    gvcfUrl: `https://lims.example.invalid/files/${GVCFS[n % GVCFS.length]}`,
    basicInfo: {
      // Later rounds reuse the templates with a different surname so names don't repeat.
      patient: { name: `${fullName.split(" ")[0]} ${SURNAMES[(i + round * 5) % ROWS.length]}`, patientId: `MRN-${String(n * 10 + 8).padStart(6, "0")}`, age, sex, ancestry: "South Asian (self-reported)" },
      specimen: { sampleId: id, type: n % 5 === 3 ? "Buccal swab" : "Peripheral blood (EDTA)", collectedDate: collected, receivedDate: daysAgo(1 + (n % 4)), issuedDate: "" },
      order: { clinician, facility, indication },
    },
    requestedDrugs: drugs,
  };
}
