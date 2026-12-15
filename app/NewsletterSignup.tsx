"use client";

import { useState } from "react";
import Link from "next/link";
import { NEWSLETTER_CONSENT_TEXT } from "./lib/newsletter";

// Weekly email sign-up box. Light sky-blue panel with a turquoise frame, in
// line with the site's design rule (no dark backgrounds).
export default function NewsletterSignup({ source }: { source: "home" | "blog" | "post" | "weekly" }) {
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [msg, setMsg] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    setMsg("");
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent: true, source, website }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState("done");
        return;
      }
      setMsg(data.error || "Could not sign you up. Please try again.");
    } catch {
      setMsg("Network error. Please try again.");
    }
    setState("idle");
  }

  return (
    <section aria-labelledby={`newsletter-${source}`} className="rounded-xl border-2 border-[#14B8A6] bg-[#F0F9FF] p-6 sm:p-8">
      <div className="mx-auto max-w-2xl text-center">
        <h2 id={`newsletter-${source}`} className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
          UK rising products, once a week
        </h2>
        <p className="mt-2 text-sm text-[#475569]">
          One short email: what moved in UK searches, what stalled, and one product worth a closer look. Free.
        </p>
        {state === "done" ? (
          <p role="status" className="mt-5 rounded-md border border-[#16A34A]/40 bg-white px-4 py-3 text-sm font-medium text-[#15803D]">
            Thanks - you are signed up. You can unsubscribe at any time from any email. If you unsubscribed in the past and want to come back, email info@ukviralradar.com.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor={`newsletter-email-${source}`} className="sr-only">
                Email address
              </label>
              <input
                id={`newsletter-email-${source}`}
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                placeholder="you@example.co.uk"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full flex-1 rounded-md border border-[#94A3B8] bg-white px-3 py-2.5 text-sm text-[#0F172A]"
              />
              {/* Honeypot: hidden from people, filled in by bots. */}
              <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label>
                  Website
                  <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </label>
              </div>
              <button
                type="submit"
                disabled={state === "busy"}
                className="rounded-md bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {state === "busy" ? "Signing up…" : "Send me the weekly list"}
              </button>
            </div>
            {msg && (
              <p role="alert" className="mt-2 text-sm text-[#B91C1C]">
                {msg}
              </p>
            )}
            <p className="mt-3 text-xs text-[#64748B]">
              {NEWSLETTER_CONSENT_TEXT} See our{" "}
              <Link href="/privacy" className="font-medium text-[#0F766E] underline">
                Privacy Policy
              </Link>
              .
            </p>
          </form>
        )}
      </div>
    </section>
  );
}
