import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit, makeOtp, normalizeEmail, OtpEmailError, sendOtpEmail, verifyTurnstile } from "@/lib/auth-security";
import { REGISTRATION_REQUEST_ACCEPTED, registrationFailureCode } from "@/lib/registration-feedback";
import { apiMessage } from "@/lib/api-localized-messages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const TERMS_VERSION = "2026-12-19";
const MINIMUM_AGE = 16;

async function accepted(request: NextRequest) {
  return NextResponse.json({ ...REGISTRATION_REQUEST_ACCEPTED, message: await apiMessage("REGISTRATION_REQUEST_ACCEPTED") }, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}

async function unavailable(request: NextRequest, reference: string) {
  return NextResponse.json(
    { code: "REGISTRATION_UNAVAILABLE", error: await apiMessage("REGISTRATION_UNAVAILABLE"), reference },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

function logRegistrationFailure(reference: string, phase: string, code: string) {
  // Never log email, phone, OTP, Turnstile token, request body, or provider details.
  console.error(JSON.stringify({
    event: "registration_failure",
    reference,
    phase,
    code,
  }));
}

export async function POST(request: NextRequest) {
  const reference = randomUUID();
  let phase = "request";
  try {
    let body: Record<string, unknown>;
    try {
      body = await request.json() as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { code: "INVALID_REGISTRATION_DATA", error: await apiMessage("INVALID_REGISTRATION_DATA") },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const email = normalizeEmail(String(body.email ?? ""));
    const displayName = String(body.displayName ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const countryCode = String(body.countryCode ?? "").trim().toUpperCase();
    const dateOfBirth = new Date(String(body.dateOfBirth ?? ""));
    const turnstileToken = String(body.turnstileToken ?? "");

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ code: "INVALID_REGISTRATION_DATA", error: await apiMessage("INVALID_REGISTRATION_DATA") }, { status: 400 });
    }
    if (displayName.length < 2 || displayName.length > 40 || !/^\+[1-9]\d{7,14}$/.test(phone)) {
      return NextResponse.json({ code: "INVALID_REGISTRATION_DATA", error: await apiMessage("INVALID_REGISTRATION_DATA") }, { status: 400 });
    }
    if (!/^[A-Z]{2}$/.test(countryCode) || !Number.isFinite(dateOfBirth.getTime())) {
      return NextResponse.json({ code: "INVALID_REGISTRATION_DATA", error: await apiMessage("INVALID_REGISTRATION_DATA") }, { status: 400 });
    }
    const ageCutoff = new Date();
    ageCutoff.setFullYear(ageCutoff.getFullYear() - MINIMUM_AGE);
    if (dateOfBirth > ageCutoff || dateOfBirth < new Date("1900-01-01") || body.termsAccepted !== true) {
      return NextResponse.json({ code: "INVALID_REGISTRATION_DATA", error: await apiMessage("INVALID_REGISTRATION_DATA") }, { status: 400 });
    }

    phase = "turnstile";
    if (!await verifyTurnstile(turnstileToken, request.headers.get("x-real-ip"))) {
      return NextResponse.json(
        { code: "TURNSTILE_FAILED", error: await apiMessage("TURNSTILE_FAILED") },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    phase = "rate_limit";
    if (!await enforceRateLimit("register-email:" + email, 3, 3600)) {
      return NextResponse.json(
        { code: "REGISTRATION_RATE_LIMITED", error: await apiMessage("REGISTRATION_RATE_LIMITED") },
        { status: 429, headers: { "Cache-Control": "no-store" } },
      );
    }

    phase = "account_lookup";
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, status: true } });

    // Keep every already-registered state indistinguishable from an accepted request.
    if (existing?.status === "ACTIVE" || existing?.status === "SUSPENDED" || existing?.status === "DELETED") {
      return accepted(request);
    }

    phase = "otp_prepare";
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

    if (!accountReady) return accepted();

    phase = "email_delivery";
    try {
      await sendOtpEmail(email, otp.code, "REGISTER");
    } catch (error) {
      await prisma.emailOtp.updateMany({
        where: { email, purpose: "REGISTER", codeHash: otp.codeHash, consumedAt: null },
        data: { consumedAt: new Date() },
      });
      const code = error instanceof OtpEmailError ? error.code : "EMAIL_DELIVERY_FAILED";
      logRegistrationFailure(reference, phase, code);
      // Do not disclose whether this address maps to an account or provider policy.
      return accepted();
    }

    return accepted();
  } catch (error) {
    const code = registrationFailureCode(
      error,
      error instanceof OtpEmailError ? error.code : undefined,
    );
    logRegistrationFailure(reference, phase, code);
    return unavailable(request, reference);
  }
}
