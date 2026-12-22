import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, makeOtp, normalizeEmail, OtpEmailError, sendOtpEmail, verifyTurnstile } from "@/lib/auth-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const TERMS_VERSION = "2026-12-19";
const MINIMUM_AGE = 16;

function emailFailure(error: OtpEmailError) {
  const messages = {
    EMAIL_TEST_MODE_REQUIRED: { status: 503, message: "إعدادات البريد في بيئة الاختبار تمنع الإرسال حالياً." },
    EMAIL_TEST_RECIPIENT_NOT_ALLOWED: { status: 403, message: "بريد الاختبار غير مصرح له باستلام الرسائل." },
    EMAIL_CONFIGURATION_MISSING: { status: 503, message: "إعدادات خدمة البريد غير مكتملة." },
    EMAIL_DELIVERY_FAILED: { status: 502, message: "تعذر تسليم رمز التحقق؛ حاول لاحقاً." },
  } as const;
  const failure = messages[error.code];
  return NextResponse.json({ code: error.code, error: failure.message }, { status: failure.status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const email = normalizeEmail(String(body.email ?? ""));
    const displayName = String(body.displayName ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const countryCode = String(body.countryCode ?? "").trim().toUpperCase();
    const dateOfBirth = new Date(String(body.dateOfBirth ?? ""));
    const turnstileToken = String(body.turnstileToken ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return NextResponse.json({ error: "بيانات التسجيل غير صحيحة." }, { status: 400 });
    if (displayName.length < 2 || displayName.length > 40 || !/^\+[1-9]\d{7,14}$/.test(phone)) return NextResponse.json({ error: "راجع الاسم ورقم الهاتف بصيغة دولية." }, { status: 400 });
    if (!/^[A-Z]{2}$/.test(countryCode) || !Number.isFinite(dateOfBirth.getTime())) return NextResponse.json({ error: "راجع الدولة وتاريخ الميلاد." }, { status: 400 });
    const ageCutoff = new Date();
    ageCutoff.setFullYear(ageCutoff.getFullYear() - MINIMUM_AGE);
    if (dateOfBirth > ageCutoff || dateOfBirth < new Date("1900-01-01")) return NextResponse.json({ error: "الحد الأدنى للعمر في هذه النسخة التجريبية 16 سنة." }, { status: 400 });
    if (body.termsAccepted !== true) return NextResponse.json({ error: "يجب الموافقة على الشروط والسياسات." }, { status: 400 });
    if (!await verifyTurnstile(turnstileToken, request.headers.get("x-real-ip"))) return NextResponse.json({ error: "تعذر التحقق الأمني. أعد المحاولة." }, { status: 400 });
    if (!await enforceRateLimit("register-email:" + email, 3, 3600)) return NextResponse.json({ error: "محاولات كثيرة. حاول لاحقاً." }, { status: 429 });

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });
    if (existing?.status === "ACTIVE") return NextResponse.json({ status: "REQUEST_RECEIVED" });
    if (existing?.status === "SUSPENDED" || existing?.status === "DELETED") {
      return NextResponse.json(
        { error: "لا يمكن إكمال التسجيل لهذا الحساب. تواصل مع الدعم." },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
    }

    const otp = makeOtp(email, "REGISTER");
    const accountReady = await prisma.$transaction(async (tx) => {
      let userId: string;
      if (existing) {
        const updated = await tx.user.updateMany({
          where: { id: existing.id, status: "PENDING" },
          data: { displayName, phone, countryCode, dateOfBirth, termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() },
        });
        if (updated.count !== 1) return false;
        userId = existing.id;
      } else {
        const account = await tx.user.create({
          data: { email, displayName, phone, countryCode, dateOfBirth, termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(), status: "PENDING" },
          select: { id: true },
        });
        userId = account.id;
      }

      await tx.emailOtp.updateMany({
        where: { email, purpose: "REGISTER", consumedAt: null },
        data: { consumedAt: new Date() },
      });
      await tx.emailOtp.create({
        data: { userId, email, codeHash: otp.codeHash, purpose: "REGISTER", expiresAt: otp.expiresAt },
      });
      return true;
    });

    if (!accountReady) {
      return NextResponse.json(
        { error: "تعذر بدء التسجيل لهذه الحالة. تواصل مع الدعم." },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }

    try {
      await sendOtpEmail(email, otp.code, "REGISTER");
    } catch (error) {
      await prisma.emailOtp.updateMany({
        where: { email, purpose: "REGISTER", codeHash: otp.codeHash, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      if (error instanceof OtpEmailError) return emailFailure(error);
      return NextResponse.json({ code: "EMAIL_DELIVERY_FAILED", error: "تعذر إرسال رمز التحقق." }, { status: 502 });
    }
    return NextResponse.json({ status: "CODE_SENT" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof OtpEmailError) return emailFailure(error);
    return NextResponse.json({ code: "REGISTRATION_UNAVAILABLE", error: "تعذر إكمال التسجيل حالياً." }, { status: 503 });
  }
}
