// Sends the owner a short email when something he wants to know about
// happens: a payment, a cancellation, a free trial started. Best effort only -
// it never throws and never delays the customer for more than a few seconds,
// so a failed email can never break a payment or a sign-up.
//
// Goes to OWNER_NOTIFY_EMAIL if set, otherwise CONTACT_EMAIL, otherwise
// info@ukviralradar.com (which forwards to the owner's inbox).
const FROM = process.env.NEWSLETTER_FROM || "UK Viral Radar <info@ukviralradar.com>";

export async function notifyOwner(subject: string, lines: string[]): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.OWNER_NOTIFY_EMAIL || process.env.CONTACT_EMAIL || "info@ukviralradar.com";
  if (!key) return;
  try {
    const when = new Date().toLocaleString("en-GB", { timeZone: "Europe/London", dateStyle: "medium", timeStyle: "short" });
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM,
        to: [to],
        subject: `[UK Viral Radar] ${subject}`.replace(/[\r\n]+/g, " ").slice(0, 150),
        text: [...lines, "", `Time: ${when} (UK)`, "This is an automatic message from ukviralradar.com."].join("\n"),
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("Owner notification not sent:", res.status);
  } catch (err) {
    console.error("Owner notification failed:", err instanceof Error ? err.message : err);
  }
}
