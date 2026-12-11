import type { Report, Status } from "./db";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const dayTime = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata",
});

export const inr = (n: number) => rupees.format(n);
const exact = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
/** With paise, for amounts paid (GST can make them fractional). */
export const inrExact = (n: number) => exact.format(n);
/** Prices exclude GST; 18% is added on top when a lab adds funds. */
export const gstOn = (amount: number) => Math.round(amount * 18) / 100;
export const fmtDate = (s: string) => (s ? day.format(new Date(s)) : "—");
export const fmtDateTime = (s: string) => `${dayTime.format(new Date(s))} IST`;

export type Shown = Status | "exported" | "exportFailed";
export const STATUS: Record<Shown, { label: string; cls: string; dot: string }> = {
  processing: { label: "Processing", cls: "bg-info-soft text-info", dot: "bg-info" },
  ready: { label: "Awaiting signature", cls: "bg-warn-soft text-warn", dot: "bg-warn-dot" },
  signed: { label: "Signed", cls: "bg-ok-soft text-ok", dot: "bg-ok" },
  failed: { label: "Failed", cls: "bg-bad-soft text-bad", dot: "bg-bad" },
  exported: { label: "Exported", cls: "bg-ok-soft text-ok", dot: "bg-ok" },
  exportFailed: { label: "Export failed", cls: "bg-bad-soft text-bad", dot: "bg-bad" },
};

/** A report's status as shown: after signing it goes on to Exported (or Export failed). */
export const shown = (r: Pick<Report, "status" | "exported_at" | "export_error">): Shown =>
  r.exported_at ? "exported" : r.status === "signed" && r.export_error ? "exportFailed" : r.status;

/** Samples usually take about 30 minutes in the pipeline; past an hour, say so. */
export const takingLong = (r: Pick<Report, "status" | "created_at">) =>
  r.status === "processing" && Date.now() - Date.parse(r.created_at) > 60 * 60_000;
/**
 * Labs see credits, never rupees: 1 credit = 1 report at the lab's price (set in the admin portal),
 * so prices stay between the business owners. Rounded down; a remainder below one report is unused.
 */
export const creditsOf = (rupees: number, price: number) => Math.floor(rupees / price + 1e-9);
/** Below this many credits the sidebar and Settings warn that they're running low. */
export const LOW_CREDITS = 10;
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
