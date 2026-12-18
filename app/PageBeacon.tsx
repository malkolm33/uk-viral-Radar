"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

// Sends one anonymous "page viewed" count per page, and a count when a main
// button is pressed. No cookie, nothing stored in the browser. See
// app/api/event/route.ts for exactly what is kept.
function send(payload: Record<string, string>) {
  try {
    const body = new Blob([JSON.stringify(payload)], { type: "application/json" });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/event", body);
    else fetch("/api/event", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    // Counting visits must never break the page.
  }
}

export default function PageBeacon() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;
    let referrer = "";
    // The referring site is only known on the first page of a visit.
    if (first.current) {
      first.current = false;
      try {
        if (document.referrer) referrer = new URL(document.referrer).host;
      } catch {
        referrer = "";
      }
    }
    send({ e: "view", p: pathname, r: referrer });
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      const target = event.target as Element | null;
      if (!target || !target.closest) return;
      let label = "";
      const link = target.closest("a");
      const button = target.closest("button");
      if (link && (link.getAttribute("href") || "").startsWith("/login?mode=signup")) label = "signup_link";
      else if (link && link.getAttribute("href") === "/tools/saturation-checker") label = "checker_link";
      else if (link && link.getAttribute("href") === "/uk-product-pulse") label = "pulse_link";
      else if (button) {
        const text = (button.textContent || "").trim().toLowerCase();
        if (text.startsWith("start 7-day") || text.startsWith("start free trial")) label = "trial_button";
        else if (text.startsWith("upgrade")) label = "upgrade_button";
        else if (text.startsWith("send me the weekly")) label = "newsletter";
      }
      if (label) send({ e: "cta", p: window.location.pathname, c: label });
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
