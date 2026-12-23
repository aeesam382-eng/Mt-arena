export const REGISTRATION_REQUEST_ACCEPTED = {
  status: "REQUEST_RECEIVED",
  message:
    "إذا كان البريد مؤهلاً لإكمال التسجيل، فستصلك رسالة تحتوي على رمز التحقق. إذا كان لديك حساب بالفعل، استخدم تسجيل الدخول.",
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

const REGISTRATION_ERROR_MESSAGES: Record<string, string> = {
  INVALID_REGISTRATION_DATA: "راجع البيانات المدخلة وحاول مجدداً.",
  TURNSTILE_FAILED: "تعذر التحقق الأمني. أعد المحاولة.",
  REGISTRATION_RATE_LIMITED: "وصلت إلى حد المحاولات مؤقتاً. انتظر قليلاً ثم حاول مجدداً.",
  EMAIL_DELIVERY_FAILED: "تعذر إرسال رسالة التحقق حالياً. حاول لاحقاً.",
  REGISTRATION_UNAVAILABLE: "تعذر إكمال التسجيل حالياً. حاول لاحقاً.",
};

export function registrationErrorMessage(code: string, status?: number): string {
  if (REGISTRATION_ERROR_MESSAGES[code]) return REGISTRATION_ERROR_MESSAGES[code];
  if (status === 429) return REGISTRATION_ERROR_MESSAGES.REGISTRATION_RATE_LIMITED;
  if (status === 400) return REGISTRATION_ERROR_MESSAGES.INVALID_REGISTRATION_DATA;
  return "تعذر إكمال الطلب حالياً. حاول لاحقاً.";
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

/**
 * Preserve internal Rate Limit failure codes in server logs while keeping
 * the public registration response generic and anti-enumeration safe.
 */
export function registrationFailureCode(
  error: unknown,
  otpEmailErrorCode?: string,
): string {
  if (otpEmailErrorCode) return otpEmailErrorCode;
  if (error instanceof Error && error.message.startsWith("RATE_LIMIT_")) {
    return error.message;
  }
  return "REGISTRATION_UNAVAILABLE";
}
