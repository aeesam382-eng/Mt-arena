import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  enforceRateLimit,
  makeOtp,
  normalizeEmail,
  OtpEmailError,
  sendOtpEmail,
  verifyTurnstile,
} from "@/lib/auth-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const TERMS_VERSION = "2026-12-19";
const MINIMUM_AGE = 16;

function emailFailure(error: OtpEmailError) {
  const messages = {
    EMAIL_TEST_MODE_REQUIRED: {
      status: 503,
      message: "إعدادات البريد في بيئة الاختبار تمنع الإرسال حالياً. راجع إعداد وضع الاختبار ثم حاول مجدداً.",
    },
    EMAIL_TEST_RECIPIENT_NOT_ALLOWED: {
      status: 403,
      message: "بريد الاختبار غير مصرح له باستلام الرسائل. راجع عنوان المستلم المسموح في إعدادات الاختبار.",
    },
    EMAIL_CONFIGURATION_MISSING: {
      status: 503,
      message: "إعدادات خدمة البريد غير مكتملة. يرجى مراجعتها قبل إعادة المحاولة.",
    },
    EMAIL_DELIVERY_FAILED: {
      status: 502,
      message: "تعذر على خدمة البريد تسليم رمز التحقق. لم يتم إنشاء رمز صالح؛ حاول لاحقاً.",
    },
  } as const;
  const failure = messages[error.code];
  return NextResponse.json(
    { code: error.code, error: failure.message },
    { status: failure.status, headers: { "Cache-Control": "no-store" } },
  );
}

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
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || email.length > 254) return NextResponse.json({ error: "بيانات التسجيل غير صحيحة." }, { status: 400 });
    if (displayName.length < 2 || displayName.length > 40 || !/^\\+[1-9]\\d{7,14}$/.test(phone)) return NextResponse.json({ error: "راجع الاسم ورقم الهاتف بصيغة دولية." }, { status: 400 });
    if (!/^[A-Z]{2}$/.test(countryCode) || !/^\\d{5,20}$/.test(gamePlayerId) || !Number.isFinite(dateOfBirth.getTime())) return NextResponse.json({ error: "راجع الدولة ومعرّف PUBG Mobile وتاريخ الميلاد." }, { status: 400 });
    const ageCutoff = new Date();
    ageCutoff.setFullYear(ageCutoff.getFullYear() - MINIMUM_AGE);
    if (dateOfBirth > ageCutoff || dateOfBirth < new Date("1900-01-01")) return NextResponse.json({ error: "الحد الأدنى للعمر في هذه النسخة التجريبية 16 سنة." }, { status: 400 });
    if (body.termsAccepted !== true) return NextResponse.json({ error: "يجب الموافقة على الشروط والسياسات." }, { status: 400 });

    const remoteIp = request.headers.get("x-real-ip");
    if (!await verifyTurnstile(turnstileToken, remoteIp)) return NextResponse.json({ error: "تعذر التحقق الأمني. أعد المحاولة." }, { status: 400 });
    if (!await enforceRateLimit(\`register-email:\${email}\`, 3, 60 * 60)) return NextResponse.json({ error: "محاولات كثيرة. حاول لاحقاً." }, { status: 429 });

    const game = await prisma.game.findUnique({
      where: { slug: "pubg-mobile" },
      select: {
        slug: true,
        isEnabled: true,
        communities: { select: { id: true, isEnabled: true }, take: 1 },
      },
    });
    const activeCommunity = game?.communities[0];
    if (!game?.isEnabled || !activeCommunity?.isEnabled) return NextResponse.json({ error: "مجتمع PUBG Mobile غير متاح للتسجيل حالياً." }, { status: 503 });
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });
    if (existing?.status !== "ACTIVE") {
      const claimed = await prisma.playerGameProfile.findFirst({ where: { gameSlug: game.slug, playerId: gamePlayerId, ...(existing ? { userId: { not: existing.id } } : {}) }, select: { id: true } });
      if (claimed) return NextResponse.json({ error: "معرّف PUBG Mobile مرتبط بحساب آخر." }, { status: 409 });
    }
    if (existing?.status === "ACTIVE") return NextResponse.json({ status: "REQUEST_RECEIVED" }, { status: 200 });

    const otp = makeOtp(email, "REGISTER");

    // Invalidate any earlier registration code before attempting delivery.
    // No new account, profile, or OTP is written until the provider accepts the email.
    await prisma.emailOtp.updateMany({
      where: { email, purpose: "REGISTER", consumedAt: null },
      data: { consumedAt: new Date() },
    });

    try {
      await sendOtpEmail(email, otp.code, "REGISTER");
    } catch (error) {
      if (error instanceof OtpEmailError) return emailFailure(error);
      return NextResponse.json(
        { code: "EMAIL_DELIVERY_FAILED", error: "تعذر إرسال رمز التحقق. لم يتم إنشاء رمز صالح؛ حاول لاحقاً." },
        { status: 502, headers: { "Cache-Control": "no-store" } },
      );
    }

    // Persist the account/profile/OTP only after successful email-provider acceptance.
    // The transaction prevents a partially-created pending account if persistence fails.
    const user = await prisma.$transaction(async (tx) => {
      const account = existing
        ? await tx.user.update({ where: { id: existing.id }, data: {
            displayName, phone, countryCode, dateOfBirth,
            termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(), status: "PENDING",
            emailVerifiedAt: null,
          } })
        : await tx.user.create({ data: {
            email, displayName, phone, countryCode, dateOfBirth,
            termsVersion: TERMS_VERSION, termsAcceptedAt: new Date(), status: "PENDING",
          } });
      await tx.playerGameProfile.upsert({
        where: { userId_gameSlug: { userId: account.id, gameSlug: game.slug } },
        create: { userId: account.id, gameSlug: game.slug, playerId: gamePlayerId, communityId: activeCommunity.id },
        update: { playerId: gamePlayerId, isVerified: false, communityId: activeCommunity.id },
      });
      await tx.emailOtp.create({ data: {
        userId: account.id, email, codeHash: otp.codeHash, purpose: "REGISTER",
        expiresAt: otp.expiresAt,
      } });
      return account;
    });

    return NextResponse.json({ status: "CODE_SENT" }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof OtpEmailError) return emailFailure(error);
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return NextResponse.json({ error: "معرّف PUBG Mobile مرتبط بحساب آخر." }, { status: 409 });
    }
    return NextResponse.json({ code: "REGISTRATION_UNAVAILABLE", error: "تعذر إكمال التسجيل حالياً. تحقق من الإعدادات وحاول لاحقاً." }, { status: 503 });
  }
}
