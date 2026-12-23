import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, makeOtp, normalizeEmail, sendOtpEmail } from "@/lib/auth-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function received() {
  return NextResponse.json(
    { status: "REQUEST_RECEIVED", message: "إذا كان البريد مرتبطاً بحساب مفعّل، فسيصلك رمز الدخول خلال قليل." },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  let email = "";
  try {
    const body = await request.json();
    email = normalizeEmail(String(body.email ?? ""));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "أدخل بريداً إلكترونياً صحيحاً." }, { status: 400 });
    }

    const ip = request.headers.get("x-real-ip") ?? "unknown";
    const [emailAllowed, ipAllowed] = await Promise.all([
      enforceRateLimit(`login-email:${email}`, 5, 15 * 60),
      enforceRateLimit(`login-ip:${ip}`, 20, 15 * 60),
    ]);
    if (!emailAllowed || !ipAllowed) {
      return NextResponse.json({ error: "محاولات كثيرة. حاول بعد قليل." }, { status: 429, headers: { "Cache-Control": "no-store" } });
    }

    const user = await prisma.user.findFirst({
      where: { email, status: "ACTIVE", emailVerifiedAt: { not: null } },
      select: { id: true },
    });
    if (!user) return received();

    const otp = makeOtp(email, "LOGIN");
    await prisma.$transaction(async (tx) => {
      await tx.emailOtp.updateMany({
        where: { email, purpose: "LOGIN", consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.emailOtp.create({
        data: { userId: user.id, email, codeHash: otp.codeHash, purpose: "LOGIN", expiresAt: otp.expiresAt },
      });
    });

    try {
      await sendOtpEmail(email, otp.code, "LOGIN");
    } catch {
      await prisma.emailOtp.updateMany({
        where: { email, purpose: "LOGIN", consumedAt: null },
        data: { consumedAt: new Date() },
      });
    }
    return received();
  } catch {
    // Keep the response indistinguishable for registered and unregistered addresses.
    return received();
  }
}
