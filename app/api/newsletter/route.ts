import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "../../lib/supabase-admin";
import { allowHit, cleanEmail, readSmallJson, sameOrigin } from "../../lib/request-guard";
import { NEWSLETTER_CONSENT_TEXT, NEWSLETTER_CONSENT_VERSION, NEWSLETTER_SOURCES } from "../../lib/newsletter";

// Weekly newsletter sign-up. Single opt-in with an explicit consent statement;
// the wording shown is stored with each row. The answer is the same whether or
// not the address was already on the list, so the form cannot be used to find
// out who is subscribed.
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Request not allowed." }, { status: 403 });
  }
  const body = await readSmallJson(request, 2000);
  if (!body) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  // Honeypot: real visitors never see or fill this field. Bots get a normal
  // looking answer and nothing is saved.
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return NextResponse.json({ ok: true });
  }
  const email = cleanEmail(body.email);
  if (!email) {
    return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  }
  if (body.consent !== true) {
    return NextResponse.json({ error: "Please confirm you want to receive the weekly email." }, { status: 400 });
  }
  if (!(await allowHit(request, "newsletter", 5, 3600))) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }
  const source = NEWSLETTER_SOURCES.find((s) => s === body.source) ?? "home";

  const { error } = await createAdminClient()
    .from("newsletter_subscribers")
    .insert([{ email, source, consent_text: `${NEWSLETTER_CONSENT_VERSION}: ${NEWSLETTER_CONSENT_TEXT}` }]);

  // 23505 = already on the list. Left exactly as it is: an existing row is
  // never changed here, so nobody can re-subscribe someone who unsubscribed.
  if (error && error.code !== "23505") {
    console.error("Newsletter sign-up failed:", error.message);
    return NextResponse.json({ error: "Could not sign you up right now. Please try again later." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
