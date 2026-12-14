"use client";

import { useEffect, useState } from "react";

// Weekly email panel on the admin page: write a subject and a short intro,
// send a test to yourself, then send to everyone. The live top 3, the
// unsubscribe link and the sender details are added automatically.
export default function NewsletterAdmin({ password }: { password: string }) {
  const [subscribers, setSubscribers] = useState<number | null>(null);
  const [subject, setSubject] = useState("");
  const [intro, setIntro] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function call(action: "stats" | "test" | "send") {
    const res = await fetch("/api/admin/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password, action, subject, intro }),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data };
  }

  useEffect(() => {
    call("stats").then(({ ok, data }) => { if (ok) setSubscribers(data.subscribers); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run(action: "test" | "send") {
    if (action === "send" && !confirm(`Send this email to all ${subscribers ?? ""} subscribers now? This cannot be undone.`)) return;
    setBusy(action);
    setMsg(null);
    const { ok, data } = await call(action);
    if (ok) setMsg({ ok: true, text: action === "test" ? "Test sent to info@ukviralradar.com. Check the inbox before sending to everyone." : `Sent to ${data.sent} subscribers.` });
    else setMsg({ ok: false, text: data.error || "Something went wrong." });
    setBusy("");
  }

  return (
    <div className="mb-8 rounded-lg border-2 border-[#14B8A6] bg-[#F0F9FF] p-6">
      <h2 className="mb-1 text-lg font-semibold text-[#0F172A]">Weekly email</h2>
      <p className="mb-4 text-sm text-[#475569]">
        Active subscribers: <strong>{subscribers ?? "…"}</strong>. The latest top 3, the unsubscribe link and your business details are
        added to every email automatically.
      </p>
      <label className="mb-1 block text-xs font-medium text-[#475569]" htmlFor="nl-subject">Subject</label>
      <input id="nl-subject" maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="UK movers this week: what rose and what stalled" className="mb-3 w-full rounded-md border border-[#94A3B8] bg-white px-3 py-2 text-sm" />
      <label className="mb-1 block text-xs font-medium text-[#475569]" htmlFor="nl-intro">Introduction (plain text, leave a blank line between paragraphs)</label>
      <textarea id="nl-intro" maxLength={5000} rows={6} value={intro} onChange={(e) => setIntro(e.target.value)} className="mb-3 w-full rounded-md border border-[#94A3B8] bg-white px-3 py-2 text-sm" />
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy !== ""} onClick={() => run("test")} className="rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {busy === "test" ? "Sending test…" : "1. Send test to info@"}
        </button>
        <button type="button" disabled={busy !== ""} onClick={() => run("send")} className="rounded-md bg-[#B45309] px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {busy === "send" ? "Sending…" : "2. Send to all subscribers"}
        </button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-[#15803D]" : "text-[#B91C1C]"}`}>{msg.text}</p>}
    </div>
  );
}
