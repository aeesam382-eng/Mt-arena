import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, makeOtp, normalizeEmail, sendOtpEmail, verifyTurnstile } from "@/lib/auth-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const TERMS_VERSION = "2026-12-19";
const MINIMUM_AGE = 16;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const displayName = String(body.displayName ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const countryCode = String(body.countryCode ?? "").trim().toUpperCase();
    const gamePlayerId = String(body.gamePlayerId ?? "").trim();
    const dateOfBirth = new Date(String(body.dateOfBirth ?? ""));
    const turnstileToken = String(body.turnstileToken ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return NextResponse.json({ error: "بيانات التسجيل غير صحيحة." }, { status: 400 });
    if (displayName.length < 2 || displayName.length > 40 || !/^\+[1-9]\d{7,14}$/.test(phone)) return NextResponse.json({ error: "راجع الاسم ورقم الهاتف بصيغة دولية." }, { status: 400 });
    if (!/^[A-Z]{2}$/.test(countryCode) || gamePlayerId.length < 2 || gamePlayerId.length > 64 || !Number.isFinite(dateOfBirth.getTime())) return NextResponse.json({ error: "راجع الدولة ومعرّف اللاعب وتاريخ الميلاد." }, { status: 400 });
    const ageCutoff = new Date();
    ageCutoff.setFullYear(ageCutoff.getFullYear() - MINIMUM_AGE);
    if (dateOfBirth > ageCutoff || dateOfBirth < new Date("1900-01-01")) return NextResponse.json({ error: "الحد الأدنى للعمر في هذه النسخة التجريبية 16 سنة." }, { status: 400 });
    if (body.termsAccepted !== true) return NextResponse.json({ error: "يجب الموافقة على الشروط والسياسات." }, { status: 400 });

    const remoteIp = request.headers.get("x-real-ip");
    if (!await verifyTurnstile(turnstileToken, remoteIp)) return NextResponse.json({ error: "تعذر التحقق الأمني. أعد المحاولة." }, { status: 400 });
    if (!await enforceRateLimit(`register-email:${email}`, 3, 60 * 60)) return NextResponse.json({ error: "محاولات كثيرة. حاول لاحقاً." }, { status: 429 });

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });
    if (existing?.status === "ACTIVE") return NextResponse.json({ status: "REQUEST_RECEIVED" }, { status: 200 });

    const otp = makeOtp(email, "REGISTER");
    const user = await prisma.$transaction(async (tx) => {
      const account = existing
        ? await tx.user.update({ where: { id: existing.id }, data: {
            displayName, phone, countryCode, gamePlayerId, dateOfBirth,
            termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(), status: "PENDING",
            emailVerifiedAt: null,
          } })
        : await tx.user.create({ data: {
            email, displayName, phone, countryCode, gamePlayerId, dateOfBirth,
            termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(), status: "PENDING",
          } });
      await tx.emailOtp.updateMany({
        where: { email, purpose: "REGISTER", consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.emailOtp.create({ data: {
        userId: account.id, email, codeHash: otp.codeHash, purpose: "REGISTER",
        expiresAt: otp.expiresAt,
      } });
      return account;
    });

    try {
      await sendOtpEmail(email, otp.code, "REGISTER");
    } catch {
      await prisma.emailOtp.updateMany({ where: { userId: user.id, purpose: "REGISTER", consumedAt: null }, data: { consumedAt: new Date() } });
      return NextResponse.json({ error: "تعذر إرسال رمز التحقق حالياً. حاول لاحقاً." }, { status: 503 });
    }
    return NextResponse.json({ status: "CODE_SENT" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "تعذر إكمال التسجيل حالياً. تحقق من إعدادات الخدمة وحاول لاحقاً." }, { status: 503 });
  }
}
