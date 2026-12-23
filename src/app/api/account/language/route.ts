import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth-session";
import { isLanguage } from "@/lib/i18n";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ status: "GUEST_PREFERENCE_SAVED" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  try {
    const body = await request.json() as { language?: unknown };
    if (!isLanguage(body.language)) {
      return NextResponse.json({ code: "INVALID_LANGUAGE" }, { status: 400, headers: { "Cache-Control": "no-store" } });
    }
    await prisma.$executeRaw`UPDATE "User" SET "preferredLanguage" = ${body.language}::"UserLanguage" WHERE "id" = ${user.id}`;
    return NextResponse.json({ status: "LANGUAGE_SAVED" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ code: "LANGUAGE_SAVE_FAILED" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
