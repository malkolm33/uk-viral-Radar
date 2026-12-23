import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "../../lib/supabase-admin";
import { allowHit, cleanEmail, readSmallJson, sameOrigin } from "../../lib/request-guard";
import { notifyOwner } from "../../lib/owner-notify";

// Private feedback box (free tools and the rankings page). What a visitor
// writes is stored for the owner only and is never shown on a public page.
// Step 1 saves the one-tap rating and returns a random id; step 2 may add a
// short comment and an optional reply address to that same row.
// No cookie, nothing kept on the visitor's device, no IP address stored with
// the feedback (the shared rate limit keeps a short-lived hash only).

const PAGES = new Set(["/tools/saturation-checker", "/tools/fee-calculator", "/tools/profit-calculator", "/dashboard"]);
const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|pingdom|uptime|curl|wget|python|node-fetch|axios/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAILY_ROWS = 300; // whole-site ceiling per day, so junk cannot fill the table
const DAILY_EMAILS = 20; // owner notifications per day

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

// Plain text only: control characters removed, long runs of blank lines
// collapsed, hard length limit. It is never rendered as HTML anywhere.
function cleanComment(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 500);
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail(403, "Request not allowed.");
  if (BOT.test(request.headers.get("user-agent") || "")) return fail(403, "Request not allowed.");
  const body = await readSmallJson(request, 2000);
  if (!body) return fail(400, "Invalid request.");
  // Honeypot: people never see this field, bots fill it in. Pretend it worked.
  if (typeof body.website === "string" && body.website) return NextResponse.json({ ok: true });

  const admin = createAdminClient();
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);

  // Step 2: add the comment to a rating saved in the last hour.
  if (typeof body.id === "string") {
    if (!UUID.test(body.id)) return fail(400, "Invalid request.");
    const comment = cleanComment(body.comment);
    const rawEmail = typeof body.email === "string" ? body.email.trim() : "";
    const email = rawEmail ? cleanEmail(rawEmail) : null;
    if (rawEmail && !email) return fail(400, "That email address does not look right. Leave it empty if you do not want a reply.");
    if (!comment) return fail(400, "Please write a few words first.");
    if (!(await allowHit(request, "feedback-note", 5, 3600))) return fail(429, "Too many messages. Please try again later.");

    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { data, error } = await admin
      .from("feedback")
      .update({ comment, email })
      .eq("id", body.id)
      .is("comment", null)
      .gte("created_at", since)
      .select("page, rating, signed_in");
    if (error) {
      console.error("Feedback note failed:", error.message);
      return fail(500, "Could not save that. Please email info@ukviralradar.com.");
    }
    if (!data || data.length === 0) return fail(400, "This feedback has already been sent.");

    const { count } = await admin
      .from("feedback")
      .select("id", { count: "exact", head: true })
      .not("comment", "is", null)
      .gte("created_at", dayStart.toISOString());
    if ((count ?? 0) <= DAILY_EMAILS) {
      const row = data[0];
      const answer = row.rating === 3 ? "Yes" : row.rating === 2 ? "Sort of" : "No";
      // Text email only; the visitor's words go in the body, never the subject.
      await notifyOwner("New feedback", [
        `Page: ${row.page}`,
        `Useful? ${answer}`,
        `Signed in: ${row.signed_in ? "yes" : "no"}`,
        `Reply address: ${email || "not given"}`,
        "",
        "What they wrote:",
        comment,
      ]);
    }
    return NextResponse.json({ ok: true });
  }

  // Step 1: the one-tap rating.
  const page = typeof body.page === "string" ? body.page : "";
  const rating = body.rating;
  if (!PAGES.has(page) || (rating !== 1 && rating !== 2 && rating !== 3)) return fail(400, "Invalid request.");
  if (!(await allowHit(request, "feedback", 8, 3600))) return fail(429, "Too many messages. Please try again later.");

  const { count: today, error: countError } = await admin
    .from("feedback")
    .select("id", { count: "exact", head: true })
    .gte("created_at", dayStart.toISOString());
  if (countError) {
    console.error("Feedback count failed:", countError.message);
    return fail(500, "Could not save that. Please email info@ukviralradar.com.");
  }
  if ((today ?? 0) >= DAILY_ROWS) return fail(429, "Too many messages today. Please email info@ukviralradar.com.");

  // Signed in or not comes from whether a session cookie exists - the account
  // itself is not looked up or recorded with the feedback.
  const signedIn = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));
  const { data, error } = await admin.from("feedback").insert([{ page, rating, signed_in: signedIn }]).select("id").single();
  if (error || !data) {
    console.error("Feedback save failed:", error?.message);
    return fail(500, "Could not save that. Please email info@ukviralradar.com.");
  }
  return NextResponse.json({ ok: true, id: data.id });
}
