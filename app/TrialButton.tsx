"use client";

import { useState } from "react";

// Starts the 7-day free trial (no card) for a logged-in account, then reloads
// the page so the full list appears.
export default function TrialButton({ compact = false }: { compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function start() {
    setBusy(true);
    setMsg("");
    try {
      const res = await fetch("/api/trial", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        window.location.reload();
        return;
      }
      setMsg(data.error || "Could not start your trial. Please try again.");
    } catch {
      setMsg("Network error. Please try again.");
    }
    setBusy(false);
  }

  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        onClick={start}
        disabled={busy}
        className={`rounded-full bg-[#2563EB] font-medium text-white disabled:opacity-60 ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"}`}
      >
        {busy ? "Starting…" : "Start 7-day free trial"}
      </button>
      <span className="text-[11px] text-[#64748B]">No card needed</span>
      {msg && (
        <span role="alert" className="max-w-[16rem] text-center text-xs text-[#B91C1C]">
          {msg}
        </span>
      )}
    </span>
  );
}
