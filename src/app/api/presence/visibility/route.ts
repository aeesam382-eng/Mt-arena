import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "غير مصرح." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ hidePresence: user.hidePresence }, { headers: { "Cache-Control": "no-store" } });
}
export async function PATCH(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "غير مصرح." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "طلب غير صالح." }, { status: 400 }); }
  if (!body || typeof body !== "object" || typeof (body as {hidePresence?: unknown}).hidePresence !== "boolean")
    return NextResponse.json({ error: "قيمة الخصوصية غير صالحة." }, { status: 400 });
  const hidePresence = (body as {hidePresence:boolean}).hidePresence;
  await prisma.user.update({ where: { id: user.id }, data: { hidePresence } });
  return NextResponse.json({ hidePresence }, { headers: { "Cache-Control": "no-store" } });
}