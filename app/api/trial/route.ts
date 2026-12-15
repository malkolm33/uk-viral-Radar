import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../lib/supabase-server";
import { createAdminClient } from "../../lib/supabase-admin";
import { notifyOwner } from "../../lib/owner-notify";
import { allowHit, sameOrigin } from "../../lib/request-guard";
import { TRIAL_DAYS } from "../../lib/trial";

// Starts the 7-day free trial for the logged-in account. The account comes
// from the verified login session, never from the request body. No payment is
// involved, so this route does not touch Stripe or PayPal.
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Request not allowed." }, { status: 403 });
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.id || !user.email) {
    return NextResponse.json({ error: "Please log in to start your free trial." }, { status: 401 });
  }
  if (!user.email_confirmed_at) {
    return NextResponse.json({ error: "Please confirm your email address first, then try again." }, { status: 403 });
  }
  if (!(await allowHit(request, "trial", 5, 3600))) {
    return NextResponse.json({ error: "Too many attempts. Please try again later." }, { status: 429 });
  }

  const endsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await createAdminClient().from("trials").insert([{ user_id: user.id, ends_at: endsAt }]);

  if (error?.code === "23505") {
    return NextResponse.json({ error: "This account has already used its free trial." }, { status: 409 });
  }
  if (error) {
    console.error("Could not start trial:", error.message);
    return NextResponse.json({ error: "Could not start your trial right now. Please try again shortly." }, { status: 500 });
  }
  await notifyOwner("A free trial has started", [`Account: ${user.email}`, `The 7-day trial ends on ${endsAt.slice(0, 10)}. No payment was taken.`]);
  return NextResponse.json({ ok: true, endsAt });
}
