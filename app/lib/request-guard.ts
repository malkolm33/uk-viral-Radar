import { createHash } from "crypto";
import type { NextRequest } from "next/server";
import { createAdminClient } from "./supabase-admin";

// Shared protection for the small public POST endpoints (newsletter, contact,
// free trial). Vercel runs many short-lived instances, so an in-memory counter
// does not work there - hits are counted in the "api_hits" table instead.

export function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

// The raw IP address is never stored - only a salted hash of it.
function hashIp(ip: string): string {
  const salt = (process.env.SUPABASE_SERVICE_ROLE_KEY || "uvr").slice(-16);
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

// A browser sends Origin on cross-site POSTs. If it is present it must be our
// own host; requests without it (server-to-server, old browsers) are let through
// and left to the rate limit.
export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.nextUrl.host;
  } catch {
    return false;
  }
}

// Reads a small JSON body. Returns null for the wrong content type, a body
// over the size limit, or anything that is not a JSON object.
export async function readSmallJson(request: NextRequest, maxBytes: number): Promise<Record<string, unknown> | null> {
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().includes("application/json")) return null;
  const declared = Number(request.headers.get("content-length") || "0");
  if (declared > maxBytes) return null;
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// true = allowed. If the table is missing or the database is down the request
// is allowed (fail open): these limits stop abuse, they do not guard secrets.
export async function allowHit(request: NextRequest, bucket: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const ipHash = hashIp(clientIp(request));
    const since = new Date(Date.now() - windowSeconds * 1000).toISOString();
    const { count, error } = await admin
      .from("api_hits")
      .select("id", { count: "exact", head: true })
      .eq("bucket", bucket)
      .eq("ip_hash", ipHash)
      .gte("created_at", since);
    if (error) {
      console.error("Rate limit check failed:", error.message);
      return true;
    }
    if ((count ?? 0) >= max) return false;
    // Housekeeping: now and then, delete counts older than two days so the
    // table stays small and hashed IPs are not kept longer than needed.
    if (Math.random() < 0.05) {
      const cutoff = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
      const { error: cleanupError } = await admin.from("api_hits").delete().lt("created_at", cutoff);
      if (cleanupError) console.error("Rate limit cleanup failed:", cleanupError.message);
    }
    const { error: insertError } = await admin.from("api_hits").insert([{ bucket, ip_hash: ipHash }]);
    if (insertError) console.error("Rate limit insert failed:", insertError.message);
    return true;
  } catch (err) {
    console.error("Rate limit check failed:", err);
    return true;
  }
}

const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

export function cleanEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 6 || email.length > 254 || !EMAIL_RE.test(email)) return null;
  return email;
}
