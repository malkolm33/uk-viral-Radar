import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "../../../lib/supabase-admin";
import { allowHit } from "../../../lib/request-guard";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Unsubscribing is a POST on purpose: email scanners open every link in a
// message, so a plain GET link would unsubscribe people by accident. The link
// in the email opens /newsletter/unsubscribe, whose button calls this. The
// token may arrive in the JSON body (our page) or in the query string
// (one-click "List-Unsubscribe-Post" from mail apps, RFC 8058).
export async function POST(request: NextRequest) {
  let token = request.nextUrl.searchParams.get("token") || "";
  // One-click requests from mail apps carry the token in the address. They
  // arrive from a few shared servers, so they are not counted per IP.
  const oneClick = token !== "";
  if (!token) {
    try {
      const text = await request.text();
      if (text.length <= 500) {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed.token === "string") token = parsed.token;
      }
    } catch {
      // not JSON - handled below as a missing token
    }
  }
  const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
  if (!UUID_RE.test(token)) {
    return NextResponse.json({ error: "This unsubscribe link is not valid." }, { status: 400, headers });
  }
  if (!oneClick && !(await allowHit(request, "unsubscribe", 60, 3600))) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429, headers });
  }
  const { error } = await createAdminClient()
    .from("newsletter_subscribers")
    .update({ unsubscribed_at: new Date().toISOString() })
    .eq("unsubscribe_token", token)
    .is("unsubscribed_at", null);
  if (error) {
    console.error("Unsubscribe failed:", error.message);
    return NextResponse.json({ error: "Could not unsubscribe right now. Email info@ukviralradar.com and we will remove you." }, { status: 500, headers });
  }
  // Same answer for a known, unknown or already-used token.
  return NextResponse.json({ ok: true }, { headers });
}
