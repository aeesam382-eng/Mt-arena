import { NextResponse } from "next/server";
import { endSession } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await endSession();
    return NextResponse.json({ status: "SIGNED_OUT" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر تسجيل الخروج حالياً. حاول مجدداً." }, { status: 503 });
  }
}
