import { uiCopy } from "@/lib/ui-copy";
import type { Language } from "@/lib/i18n";

export const REGISTRATION_REQUEST_ACCEPTED = {
  status: "REQUEST_RECEIVED",
  message: "If the email is eligible to complete registration, a verification code will be sent. If you already have an account, use sign-in.",
} as const;

export type RegistrationPayload = {
  email: string;
  displayName: string;
  phone: string;
  countryCode: string;
  dateOfBirth: string;
  termsAccepted: boolean;
  turnstileToken: string;
};

export const REGISTRATION_REQUEST_TIMEOUT_MS = 30_000;

export function registrationErrorMessage(code: string, status?: number, language: Language = "en"): string {
  const localized: Record<string, string> = {
    INVALID_REGISTRATION_DATA: uiCopy(language, "invalidRegistration"),
    TURNSTILE_FAILED: uiCopy(language, "turnstileFailed"),
    REGISTRATION_RATE_LIMITED: uiCopy(language, "rateLimited"),
    EMAIL_DELIVERY_FAILED: uiCopy(language, "emailDeliveryFailed"),
    REGISTRATION_UNAVAILABLE: uiCopy(language, "registrationUnavailable"),
  };
  if (Object.prototype.hasOwnProperty.call(localized, code)) {
    return localized[code];
  }
  if (status === 429) return localized.REGISTRATION_RATE_LIMITED;
  if (status === 400) return localized.INVALID_REGISTRATION_DATA;
  return localized.REGISTRATION_UNAVAILABLE;
}

export async function postRegistration(
  payload: RegistrationPayload,
  fetcher: typeof fetch = fetch,
  timeoutMs = REGISTRATION_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetcher("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

/** Preserve internal Rate Limit failure codes in server logs while keeping public responses anti-enumeration safe. */
export function registrationFailureCode(error: unknown, otpEmailErrorCode?: string): string {
  if (otpEmailErrorCode) return otpEmailErrorCode;
  if (error instanceof Error && error.message.startsWith("RATE_LIMIT_")) return error.message;
  return "REGISTRATION_UNAVAILABLE";
}