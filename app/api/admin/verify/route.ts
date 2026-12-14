import { NextRequest, NextResponse } from "next/server";
import { allowHit } from "../../../lib/request-guard";

export async function POST(request: NextRequest) {
  // Limits password guessing: the same password also unlocks sending email.
  if (!(await allowHit(request, "admin-verify", 20, 3600))) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  const { password } = await request.json().catch(() => ({ password: undefined }));

  // If ADMIN_PASSWORD is not configured (e.g. a Preview deployment) nobody gets in,
  // instead of "undefined === undefined" letting an empty password through.
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || typeof password !== "string" || password !== expected) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  return NextResponse.json({ ok: true });
}