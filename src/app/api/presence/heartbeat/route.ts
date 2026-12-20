import { NextResponse } from "next/server";
import { touchCurrentSession } from "@/lib/auth-session";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST() {
  try {
    await touchCurrentSession();
    return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث الحضور." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}