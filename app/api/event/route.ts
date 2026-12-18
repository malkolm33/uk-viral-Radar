import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "../../lib/supabase-admin";
import { allowHit, readSmallJson, sameOrigin } from "../../lib/request-guard";

// First-party visit counter. It stores daily TOTALS only: which page, which
// referring site, signed in or not. No cookie is set, nothing is stored on the
// visitor's device, and no IP address, user id or device detail is saved with
// a count, so one visitor cannot be told apart from another.
// The weekly audit reads these totals to see where visitors drop off.

const EVENTS = new Set(["view", "cta"]);
const CTAS = new Set(["signup_link", "trial_button", "upgrade_button", "newsletter", "checker_link", "pulse_link"]);
const PAGES = new Set(["/", "/dashboard", "/login", "/compare", "/about", "/blog", "/tools", "/contact", "/privacy", "/terms", "/reset-password", "/newsletter/unsubscribe", "/uk-rising-products", "/uk-product-pulse"]);
const BOT = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|pingdom|uptime|curl|wget|python|node-fetch|axios/i;

// Unknown paths are folded into "other" so junk requests cannot fill the table.
function cleanPath(value: unknown): string {
  if (typeof value !== "string") return "other";
  const path = value.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  if (PAGES.has(path)) return path;
  if (/^\/(blog|tools)\/[a-z0-9-]{1,90}$/.test(path)) return path;
  return "other";
}

// Only the referring site's host name is kept (never the full address).
function cleanReferrer(value: unknown, ownHost: string): string {
  if (typeof value !== "string" || !value) return "";
  const host = value.toLowerCase().replace(/^www\./, "");
  if (!/^[a-z0-9.-]{3,60}$/.test(host)) return "";
  if (host === ownHost.toLowerCase().replace(/^www\./, "")) return "";
  return host;
}

export async function POST(request: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (!sameOrigin(request)) return done;
  if (BOT.test(request.headers.get("user-agent") || "")) return done;
  const body = await readSmallJson(request, 600);
  if (!body) return done;
  const event = typeof body.e === "string" ? body.e : "";
  if (!EVENTS.has(event)) return done;
  if (!(await allowHit(request, "event", 200, 3600))) return done;

  const path = cleanPath(body.p);
  const label = event === "cta" ? (typeof body.c === "string" && CTAS.has(body.c) ? body.c : "") : "";
  if (event === "cta" && !label) return done;
  const referrer = event === "view" ? cleanReferrer(body.r, request.nextUrl.host) : "";
  // Signed in or not is read from whether a session cookie exists - the
  // account itself is not looked up or recorded.
  const signedIn = request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.includes("auth-token"));

  try {
    const { error } = await createAdminClient().rpc("bump_page_event", {
      p_event: event === "cta" ? `cta:${label}` : "view",
      p_path: path,
      p_referrer: referrer,
      p_signed_in: signedIn,
    });
    if (error) console.error("Visit count failed:", error.message);
  } catch (err) {
    console.error("Visit count failed:", err);
  }
  return done;
}
