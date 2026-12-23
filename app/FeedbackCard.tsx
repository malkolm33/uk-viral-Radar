"use client";

import { useState } from "react";
import Link from "next/link";

// Private feedback box. One tap saves the rating; a short note is optional.
// What people write goes to the owner only and is never shown on the site.
// Nothing is stored on the visitor's device - the state lives in memory only.

type Page = "/tools/saturation-checker" | "/tools/fee-calculator" | "/tools/profit-calculator" | "/dashboard";

const CHOICES = [
  { rating: 3, label: "Yes", ring: "#16A34A", fill: "#DCFCE7", ink: "#15803D", mouth: "M9 14.2c1.6 2 4.4 2 6 0" },
  { rating: 2, label: "Sort of", ring: "#D97706", fill: "#FEF3C7", ink: "#B45309", mouth: "M9 15h6" },
  { rating: 1, label: "No", ring: "#E11D48", fill: "#FFE4E6", ink: "#BE123C", mouth: "M9 15.8c1.6-2 4.4-2 6 0" },
] as const;

function Face({ mouth, ring, fill }: { mouth: string; ring: string; fill: string }) {
  return (
    <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill={fill} stroke={ring} strokeWidth="1.8" />
      <circle cx="8.8" cy="10" r="1.25" fill={ring} />
      <circle cx="15.2" cy="10" r="1.25" fill={ring} />
      <path d={mouth} fill="none" stroke={ring} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export default function FeedbackCard({ page, question, prompt }: { page: Page; question: string; prompt: string }) {
  const [step, setStep] = useState<"rate" | "note" | "done">("rate");
  const [busy, setBusy] = useState(false);
  const [id, setId] = useState("");
  const [picked, setPicked] = useState(0);
  const [comment, setComment] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [msg, setMsg] = useState("");

  async function send(payload: Record<string, unknown>) {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, website }),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  }

  async function rate(rating: number) {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const { ok, data } = await send({ page, rating });
      if (ok) {
        setPicked(rating);
        setId(typeof data.id === "string" ? data.id : "");
        setStep(typeof data.id === "string" ? "note" : "done");
      } else {
        setMsg(data.error || "Could not save that. Please try again.");
      }
    } catch {
      setMsg("Network error. Please try again.");
    }
    setBusy(false);
  }

  async function note(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const { ok, data } = await send({ id, comment, email });
      if (ok) setStep("done");
      else setMsg(data.error || "Could not save that. Please try again.");
    } catch {
      setMsg("Network error. Please try again.");
    }
    setBusy(false);
  }

  const chosen = CHOICES.find((c) => c.rating === picked);

  return (
    <section aria-labelledby="feedback-title" className="rounded-xl border-2 border-[#7DD3FC] bg-[#F0F9FF] p-5 sm:p-6">
      {step === "rate" && (
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
          <div className="text-center sm:text-left">
            <h2 id="feedback-title" className="text-base font-semibold text-[#0F172A]">{question}</h2>
            <p className="mt-1 text-xs text-[#475569]">One tap. It goes to the person who builds this, nobody else.</p>
          </div>
          <div className="flex gap-2">
            {CHOICES.map((c) => (
              <button
                key={c.rating}
                type="button"
                disabled={busy}
                onClick={() => rate(c.rating)}
                className="flex w-[84px] flex-col items-center gap-1 rounded-xl border-2 bg-white px-2 py-2.5 text-xs font-semibold transition hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"
                style={{ borderColor: c.ring, color: c.ink, outlineColor: c.ring }}
              >
                <Face mouth={c.mouth} ring={c.ring} fill={c.fill} />
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === "note" && (
        <form onSubmit={note}>
          <div className="flex items-center gap-3">
            {chosen && <Face mouth={chosen.mouth} ring={chosen.ring} fill={chosen.fill} />}
            <div>
              <h2 id="feedback-title" className="text-base font-semibold text-[#0F172A]">Thanks, that is saved.</h2>
              <p className="text-xs text-[#475569]">One more thing, only if you have a moment.</p>
            </div>
          </div>
          <label htmlFor="feedback-comment" className="mt-4 block text-sm font-medium text-[#0F172A]">{prompt}</label>
          <textarea
            id="feedback-comment"
            required
            rows={3}
            maxLength={500}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-[#94A3B8] bg-white px-3 py-2 text-sm text-[#0F172A]"
          />
          <div className="mt-1 flex justify-between text-xs text-[#64748B]">
            <span>Please do not include personal details.</span>
            <span aria-hidden="true">{comment.length}/500</span>
          </div>
          <label htmlFor="feedback-email" className="mt-3 block text-sm font-medium text-[#0F172A]">
            Email <span className="font-normal text-[#64748B]">(optional, only if you would like a reply)</span>
          </label>
          <input
            id="feedback-email"
            type="email"
            maxLength={254}
            autoComplete="email"
            placeholder="you@example.co.uk"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-[#94A3B8] bg-white px-3 py-2 text-sm text-[#0F172A] sm:max-w-sm"
          />
          {/* Honeypot: hidden from people, filled in by bots. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>
              Website
              <input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[#0D9488] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F766E] disabled:opacity-60"
            >
              {busy ? "Sending..." : "Send feedback"}
            </button>
            <button type="button" onClick={() => setStep("done")} className="text-sm text-[#475569] underline">
              Skip
            </button>
          </div>
          <p className="mt-3 text-xs text-[#64748B]">
            Private: read by us only and never published without asking you first. See our{" "}
            <Link href="/privacy" className="underline">privacy policy</Link>.
          </p>
        </form>
      )}

      {step === "done" && (
        <p role="status" id="feedback-title" className="text-center text-sm font-medium text-[#0F766E]">
          Thank you. Your feedback has been received.
        </p>
      )}

      {msg && <p role="alert" className="mt-3 text-center text-sm text-[#BE123C]">{msg}</p>}
    </section>
  );
}
