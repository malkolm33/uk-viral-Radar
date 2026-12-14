import type { LivePreview } from "./live-preview";
import { SITE_URL } from "./site";

// Builds one weekly email (HTML + plain text) for one subscriber. Every email
// names the sender, gives the postal address and carries that subscriber's own
// unsubscribe link (PECR). Light colours only, in line with the site's design
// rule; table layout and inline styles because email apps ignore stylesheets.

export const NEWSLETTER_FROM = process.env.NEWSLETTER_FROM || "UK Viral Radar <info@ukviralradar.com>";
export const NEWSLETTER_REPLY_TO = "info@ukviralradar.com";
const SENDER_LINE = "UK Viral Radar is a trading name of Şükrü Erek (sole trader), 236 Gloucester Road, Bristol, BS7 8NZ, United Kingdom.";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function signed(v: number): string {
  return `${v > 0 ? "+" : ""}${v}%`;
}

export function unsubscribePageUrl(token: string): string {
  return `${SITE_URL}/newsletter/unsubscribe?token=${token}`;
}

// Used in the List-Unsubscribe header: mail apps POST to it for one-click
// unsubscribe (RFC 8058).
export function unsubscribeOneClickUrl(token: string): string {
  return `${SITE_URL}/api/newsletter/unsubscribe?token=${token}`;
}

export function buildNewsletterEmail(input: { subject: string; intro: string; preview: LivePreview | null; token: string }) {
  const { subject, intro, preview, token } = input;
  const paragraphs = intro.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const unsubscribe = unsubscribePageUrl(token);
  const updated = preview
    ? new Date(preview.updatedAt).toLocaleDateString("en-GB", { timeZone: "Europe/London", day: "numeric", month: "long", year: "numeric" })
    : "";

  const rows = (preview?.products ?? [])
    .map((p) => {
      const bits = [
        p.searchGrowth !== null ? `UK searches ${signed(p.searchGrowth)}` : "",
        p.youtubeGrowth !== null ? `YouTube videos ${signed(p.youtubeGrowth)}` : "",
        p.competition ? `${p.competition} competition` : "",
      ].filter(Boolean);
      return { p, bits };
    });

  const html = `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#F0F9FF;font-family:Arial,Helvetica,sans-serif;color:#0F172A;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F0F9FF;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#FFFFFF;border:2px solid #14B8A6;border-radius:12px;">
<tr><td style="padding:24px 28px 8px 28px;">
<p style="margin:0;font-size:13px;font-weight:bold;color:#0F766E;">UK Viral Radar · weekly email</p>
<h1 style="margin:8px 0 0 0;font-size:22px;line-height:1.3;color:#0F172A;">${esc(subject)}</h1>
</td></tr>
<tr><td style="padding:8px 28px 4px 28px;font-size:15px;line-height:1.6;color:#334155;">
${paragraphs.map((p) => `<p style="margin:12px 0;">${esc(p).replace(/\n/g, "<br>")}</p>`).join("\n")}
</td></tr>
${rows.length ? `<tr><td style="padding:8px 28px 4px 28px;">
<p style="margin:8px 0;font-size:14px;font-weight:bold;color:#0F172A;">Latest top 3 on our UK watchlist <span style="font-weight:normal;color:#64748B;">(updated ${esc(updated)})</span></p>
${rows.map(({ p, bits }) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;"><tr><td style="padding:12px 14px;">
<p style="margin:0;font-size:15px;font-weight:bold;color:#0F172A;">#${p.rank} ${esc(p.name)} <span style="font-weight:normal;color:#64748B;">· Viral Score ${p.score}/100</span></p>
<p style="margin:6px 0 0 0;font-size:13px;color:#475569;">${esc(bits.join(" · "))}</p>
</td></tr></table>`).join("\n")}
<p style="margin:8px 0;font-size:12px;color:#64748B;">Growth is week on week: the last 7 days against the 7 before. Scores are signals to investigate, not predictions or advice.</p>
</td></tr>` : ""}
<tr><td align="center" style="padding:16px 28px 24px 28px;">
<a href="${SITE_URL}/dashboard" style="display:inline-block;background:#0F766E;color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:bold;padding:12px 22px;border-radius:999px;">See the daily rankings</a>
</td></tr>
<tr><td style="padding:16px 28px 24px 28px;border-top:1px solid #E2E8F0;font-size:12px;line-height:1.6;color:#64748B;">
<p style="margin:0;">You are receiving this because you signed up for the UK Viral Radar weekly email at ukviralradar.com.</p>
<p style="margin:8px 0 0 0;"><a href="${unsubscribe}" style="color:#0F766E;">Unsubscribe</a> at any time, or reply to this email and we will remove you.</p>
<p style="margin:8px 0 0 0;">${esc(SENDER_LINE)}</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = [
    subject,
    "",
    ...paragraphs,
    "",
    ...(rows.length
      ? [`Latest top 3 on our UK watchlist (updated ${updated}):`, ...rows.map(({ p, bits }) => `#${p.rank} ${p.name} - Viral Score ${p.score}/100 - ${bits.join(", ")}`), "Growth is week on week: the last 7 days against the 7 before. Scores are signals to investigate, not predictions or advice.", ""]
      : []),
    `Daily rankings: ${SITE_URL}/dashboard`,
    "",
    "You are receiving this because you signed up for the UK Viral Radar weekly email at ukviralradar.com.",
    `Unsubscribe: ${unsubscribe} (or reply to this email and we will remove you)`,
    SENDER_LINE,
  ].join("\n");

  return { html, text };
}
