"use client";

import { useState } from "react";

export default function UnsubscribeForm() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [msg, setMsg] = useState("");

  async function unsubscribe() {
    const token = new URLSearchParams(window.location.search).get("token") || "";
    setState("busy");
    setMsg("");
    try {
      const res = await fetch("/api/newsletter/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState("done");
        return;
      }
      setMsg(data.error || "Could not unsubscribe. Please try again.");
    } catch {
      setMsg("Network error. Please try again.");
    }
    setState("idle");
  }

  if (state === "done") {
    return (
      <p role="status" className="mt-6 rounded-md border border-[#16A34A]/40 bg-[#F0FDF4] px-4 py-3 text-sm font-medium text-[#15803D]">
        You have been unsubscribed. You will not receive the weekly email again.
      </p>
    );
  }
  return (
    <div className="mt-6">
      <button
        onClick={unsubscribe}
        disabled={state === "busy"}
        className="rounded-md bg-[#0F766E] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {state === "busy" ? "Unsubscribing…" : "Unsubscribe me"}
      </button>
      {msg && (
        <p role="alert" className="mt-3 text-sm text-[#B91C1C]">
          {msg}
        </p>
      )}
    </div>
  );
}
