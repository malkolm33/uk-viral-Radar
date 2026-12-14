import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "../../lib/supabase-admin";
import { allowHit, cleanEmail, readSmallJson, sameOrigin } from "../../lib/request-guard";

// One line of plain text: no line breaks (they could inject extra email
// headers) and a hard length limit.
function oneLine(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Request not allowed." }, { status: 403 });
  }
  const body = await readSmallJson(request, 12000);
  if (!body) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const name = oneLine(body.name, 100);
  const email = cleanEmail(body.email);
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 5000) : "";

  if (!name || !email || !message) {
    return NextResponse.json({ error: "Please fill in your name, a valid email address and a message." }, { status: 400 });
  }
  if (!(await allowHit(request, "contact", 5, 3600))) {
    return NextResponse.json({ error: "Too many messages. Please try again later or email info@ukviralradar.com." }, { status: 429 });
  }

  const supabaseAdmin = createAdminClient();
  const { error: dbError } = await supabaseAdmin
    .from("contact_submissions")
    .insert([{ name, email, message }]);

  if (dbError) {
    // Details stay in the server log; the visitor gets a generic message.
    console.error("Contact form save failed:", dbError.message);
    return NextResponse.json({ error: "Could not send your message. Please email info@ukviralradar.com." }, { status: 500 });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.CONTACT_EMAIL;

  if (resendKey && toEmail) {
    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "UK Viral Radar <onboarding@resend.dev>",
          to: [toEmail],
          reply_to: email,
          subject: `New contact form message from ${name}`,
          text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
        }),
      });
    } catch {
      // Email is a best-effort notification - the message is already saved
      // in Supabase either way, so a failed email send shouldn't fail the request.
    }
  }

  return NextResponse.json({ success: true });
}
