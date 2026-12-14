import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "../../../../lib/supabase-admin";
import { allowHit } from "../../../../lib/request-guard";

// The admin page's product list. Read on the server so the "products" table
// is not readable with the public browser key (that would let anyone fetch the
// whole Pro list without paying).
export async function POST(request: NextRequest) {
  if (!(await allowHit(request, "admin-list", 120, 3600))) {
    return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }
  const body = await request.json().catch(() => ({}));
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || typeof body?.password !== "string" || body.password !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { data, error } = await createAdminClient()
    .from("products")
    .select("id, name, category, trend_status, viral_score, last_updated")
    .order("id", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load products." }, { status: 500 });
  return NextResponse.json({ products: data ?? [] });
}
