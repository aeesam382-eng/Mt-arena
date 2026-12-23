import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authLimits, enforceRateLimit, normalizeEmail, verifyOtpHash } from "@/lib/auth-security";
import { startSession } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const code = String(body.code ?? "").trim();
    const purpose = body.purpose === "LOGIN" ? "LOGIN" : "REGISTER";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
      return NextResponse.json({ error: "البريد أو الرمز غير صحيح." }, { status: 400 });
    }
    if (!await enforceRateLimit(`verify:${email}`, 10, 15 * 60)) {
      return NextResponse.json({ error: "محاولات كثيرة. حاول بعد قليل." }, { status: 429 });
    }
    const otp = await prisma.emailOtp.findFirst({
      where: { email, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });
    if (!otp || otp.attempts >= authLimits.maxOtpAttempts) {
      return NextResponse.json({ error: "الرمز غير صالح أو انتهت صلاحيته. اطلب رمزاً جديداً." }, { status: 400 });
    }
    if (!verifyOtpHash(email, purpose, code, otp.codeHash)) {
      await prisma.emailOtp.updateMany({
        where: { id: otp.id, consumedAt: null, attempts: { lt: authLimits.maxOtpAttempts } },
        data: { attempts: { increment: 1 } },
      });
      return NextResponse.json({ error: "الرمز غير صحيح." }, { status: 400 });
    }

    const user = await prisma.$transaction(async (tx) => {
      const consumed = await tx.emailOtp.updateMany({
        where: {
          id: otp.id,
          consumedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: authLimits.maxOtpAttempts },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count !== 1) return null;

      if (purpose === "REGISTER") {
        if (!otp.userId) return null;
        const activated = await tx.user.updateMany({
          where: {
            id: otp.userId,
            email,
            status: "PENDING",
            emailVerifiedAt: null,
          },
          data: { emailVerifiedAt: new Date(), status: "ACTIVE" },
        });
        if (activated.count !== 1) return null;
        return tx.user.findUnique({ where: { id: otp.userId } });
      }

      return tx.user.findFirst({
        where: { email, status: "ACTIVE", emailVerifiedAt: { not: null } },
      });
    });

    if (!user) {
      return NextResponse.json({ error: "الرمز غير صالح أو استُخدم مسبقاً. اطلب رمزاً جديداً." }, { status: 400 });
    }
    await startSession(user.id);
    return NextResponse.json({ status: "VERIFIED" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر التحقق حالياً. حاول لاحقاً." }, { status: 503 });
  }
}
