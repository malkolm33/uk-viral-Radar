import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "../../../lib/supabase-admin";
import { allowHit, cleanEmail, readSmallJson, sameOrigin } from "../../../lib/request-guard";
import { getLivePreview } from "../../../lib/live-preview";
import { buildNewsletterEmail, NEWSLETTER_FROM, NEWSLETTER_REPLY_TO, unsubscribeOneClickUrl } from "../../../lib/newsletter-email";

// Sending the weekly email, from the admin page only.
//   action "stats" - how many people are subscribed
//   action "test"  - send the email to ONE subscribed address (default info@)
//   action "send"  - send it to every active subscriber, at most once a day
// Protected by ADMIN_PASSWORD (kept on the server) and a limit on attempts.
export const maxDuration = 60;

const isAdmin = (password: unknown) => {
  const expected = process.env.ADMIN_PASSWORD;
  return !!expected && typeof password === "string" && password === expected;
};

type Subscriber = { email: string; unsubscribe_token: string };

async function sendBatch(resendKey: string, subject: string, intro: string, subscribers: Subscriber[], preview: Awaited<ReturnType<typeof getLivePreview>>, idempotencyKey: string) {
  const emails = subscribers.map((s) => {
    const { html, text } = buildNewsletterEmail({ subject, intro, preview, token: s.unsubscribe_token });
    return {
      from: NEWSLETTER_FROM,
      to: [s.email],
      reply_to: NEWSLETTER_REPLY_TO,
      subject,
      html,
      text,
      headers: {
        "List-Unsubscribe": `<${unsubscribeOneClickUrl(s.unsubscribe_token)}>, <mailto:${NEWSLETTER_REPLY_TO}?subject=unsubscribe>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    };
  });
  let res: Response;
  try {
    res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      // The idempotency key makes a repeated call for the same batch harmless.
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(emails),
    });
  } catch {
    return { ok: false as const, detail: "Could not reach the email service." };
  }
  if (!res.ok) {
    const detail = (await res.text()).replace(/[^\s@"]+@[^\s@"]+/g, "[email]").slice(0, 300);
    return { ok: false as const, detail: `Resend ${res.status}: ${detail}` };
  }
  return { ok: true as const };
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ error: "Request not allowed." }, { status: 403 });
  }
  const body = await readSmallJson(request, 20000);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (!(await allowHit(request, "admin-newsletter", 30, 3600))) {
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }
  if (!isAdmin(body.password)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const action = body.action;

  if (action === "stats") {
    const { count, error } = await admin
      .from("newsletter_subscribers")
      .select("id", { count: "exact", head: true })
      .is("unsubscribed_at", null);
    if (error) return NextResponse.json({ error: "Could not read the subscriber list." }, { status: 500 });
    return NextResponse.json({ subscribers: count ?? 0 });
  }

  if (action !== "test" && action !== "send") {
    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  }

  const subject = typeof body.subject === "string" ? body.subject.replace(/[\r\n]+/g, " ").trim().slice(0, 150) : "";
  const intro = typeof body.intro === "string" ? body.intro.trim().slice(0, 5000) : "";
  if (subject.length < 5 || intro.length < 20) {
    return NextResponse.json({ error: "Please write a subject and a short introduction first." }, { status: 400 });
  }
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return NextResponse.json({ error: "RESEND_API_KEY is not set on the server." }, { status: 503 });

  const preview = await getLivePreview();

  if (action === "test") {
    const to = cleanEmail(body.to) ?? "info@ukviralradar.com";
    const { data, error } = await admin
      .from("newsletter_subscribers")
      .select("email, unsubscribe_token")
      .eq("email", to)
      .is("unsubscribed_at", null)
      .limit(1);
    if (error) return NextResponse.json({ error: "Could not read the subscriber list." }, { status: 500 });
    if (!data?.length) {
      return NextResponse.json({ error: "That address is not an active subscriber. Sign it up on the home page first, then send the test." }, { status: 400 });
    }
    const sent = await sendBatch(resendKey, `[TEST] ${subject}`, intro, data as Subscriber[], preview, `test-${Date.now()}`);
    if (!sent.ok) {
      console.error("Newsletter test failed:", sent.detail);
      return NextResponse.json({ error: `The email service refused the test. ${sent.detail}` }, { status: 502 });
    }
    return NextResponse.json({ ok: true, sent: 1 });
  }

  // Real send. The list must fit inside one day's allowance of the email
  // service (Resend's free plan: 100 emails a day). Checked BEFORE anything is
  // sent, so a list that is too big is refused whole instead of being emailed
  // in part. Raise NEWSLETTER_MAX_RECIPIENTS after upgrading the Resend plan.
  const maxRecipients = Number(process.env.NEWSLETTER_MAX_RECIPIENTS) || 90;
  const { count: activeCount, error: countError } = await admin
    .from("newsletter_subscribers")
    .select("id", { count: "exact", head: true })
    .is("unsubscribed_at", null);
  if (countError) return NextResponse.json({ error: "Could not read the subscriber list. Nothing was sent." }, { status: 500 });
  if ((activeCount ?? 0) === 0) return NextResponse.json({ error: "There are no active subscribers yet." }, { status: 400 });
  if ((activeCount ?? 0) > maxRecipients) {
    return NextResponse.json(
      { error: `The list has ${activeCount} subscribers but the current daily sending limit is ${maxRecipients}. Nothing was sent. The Resend plan needs upgrading first.` },
      { status: 400 }
    );
  }

  // One issue per day: the day is claimed first, so pressing the
  // button twice (or two tabs) cannot email everyone twice.
  const issueKey = new Date().toISOString().slice(0, 10);
  const { error: claimError } = await admin.from("newsletter_issues").insert([{ issue_key: issueKey, subject }]);
  if (claimError?.code === "23505") {
    return NextResponse.json({ error: "A newsletter has already been sent today. Only one can be sent per day." }, { status: 409 });
  }
  if (claimError) {
    console.error("Newsletter issue claim failed:", claimError.message);
    return NextResponse.json({ error: "Could not start the send. Nothing was sent." }, { status: 500 });
  }

  const { data: subscribers, error } = await admin
    .from("newsletter_subscribers")
    .select("email, unsubscribe_token")
    .is("unsubscribed_at", null)
    .order("created_at", { ascending: true })
    .limit(maxRecipients);
  if (error || !subscribers) {
    await admin.from("newsletter_issues").delete().eq("issue_key", issueKey);
    return NextResponse.json({ error: "Could not read the subscriber list. Nothing was sent." }, { status: 500 });
  }

  let sentCount = 0;
  let failure = "";
  for (let i = 0; i < subscribers.length; i += 50) {
    const chunk = subscribers.slice(i, i + 50) as Subscriber[];
    const sent = await sendBatch(resendKey, subject, intro, chunk, preview, `${issueKey}-${i}`);
    if (!sent.ok) {
      failure = sent.detail;
      break;
    }
    sentCount += chunk.length;
  }
  await admin.from("newsletter_issues").update({ recipients: sentCount, sent_at: new Date().toISOString() }).eq("issue_key", issueKey);
  if (failure) {
    console.error("Newsletter send stopped:", failure);
    // Nothing went out: free the day so it can be tried again after the fix.
    if (sentCount === 0) await admin.from("newsletter_issues").delete().eq("issue_key", issueKey);
    return NextResponse.json({ error: `Sending stopped after ${sentCount} of ${subscribers.length}. ${failure}`, sent: sentCount }, { status: 502 });
  }
  return NextResponse.json({ ok: true, sent: sentCount });
}
