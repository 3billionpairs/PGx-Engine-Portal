// Alerts for the PGx Engine team (pipeline errors, password requests), emailed through Resend.
// Without RESEND_API_KEY they're only logged. support@ is for labs; alerts go to admin@.
const TO = "admin@3billionpairs.com";
const FROM = "PGx Engine alerts <alerts@3billionpairs.com>"; // the domain must be verified in Resend

/** Emails the team. Never throws: an alert that can't be sent mustn't break the lab's request. */
export async function notify(subject: string, lines: string[]) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return void console.warn(`Alert (not emailed, RESEND_API_KEY unset): ${subject}\n${lines.join("\n")}`);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [TO], subject: `[PGx Engine] ${subject}`, text: lines.join("\n") }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) console.error(`Alert email refused (HTTP ${res.status}): ${await res.text()}`);
  } catch (e) {
    console.error("Alert email failed:", e);
  }
}
