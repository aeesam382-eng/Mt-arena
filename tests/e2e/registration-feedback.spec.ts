import { expect, test } from "@playwright/test";
import {
  postRegistration,
  registrationErrorMessage,
  REGISTRATION_REQUEST_ACCEPTED,
  REGISTRATION_REQUEST_TIMEOUT_MS,
  RegistrationPayload,
  registrationFailureCode,
} from "../../src/lib/registration-feedback";

const payload: RegistrationPayload = {
  email: "player@example.test",
  displayName: "Test Player",
  phone: "+12025550100",
  countryCode: "US",
  dateOfBirth: "1995-01-01",
  termsAccepted: true,
  turnstileToken: "test-turnstile-token",
};

test("registration error messages are mapped to safe Arabic feedback", () => {
  expect(registrationErrorMessage("INVALID_REGISTRATION_DATA", undefined, "ar"))
    .toBe("راجع البيانات المدخلة وحاول مجدداً.");
  expect(registrationErrorMessage("TURNSTILE_FAILED", undefined, "ar"))
    .toBe("تعذر التحقق الأمني. أعد المحاولة.");
  expect(registrationErrorMessage("REGISTRATION_RATE_LIMITED", 429, "ar"))
    .toContain("حد المحاولات");
  expect(registrationErrorMessage("REGISTRATION_UNAVAILABLE", 503, "ar"))
    .toContain("حالياً");
  expect(registrationErrorMessage("UNKNOWN_INTERNAL_CODE", 500, "ar"))
    .toBe("تعذر إكمال التسجيل حالياً. حاول لاحقاً.");
});

test("registration error messages return localized safe feedback in all supported languages", () => {
  const languages = ["en", "ar", "hi", "pt", "de"] as const;
  const codes = [
    "INVALID_REGISTRATION_DATA",
    "TURNSTILE_FAILED",
    "REGISTRATION_RATE_LIMITED",
    "EMAIL_DELIVERY_FAILED",
    "REGISTRATION_UNAVAILABLE",
  ];

  for (const language of languages) {
    for (const code of codes) {
      const message = registrationErrorMessage(code, undefined, language);
      expect(typeof message).toBe("string");
      expect(message.length).toBeGreaterThan(0);
      expect(message).not.toBe(code);
    }
  }
});

test("registration error messages safely reject inherited property names", () => {
  for (const code of ["toString", "constructor", "__proto__"]) {
    const message = registrationErrorMessage(code, 500, "en");
    expect(message).toBe(
      registrationErrorMessage("REGISTRATION_UNAVAILABLE", 500, "en"),
    );
    expect(typeof message).toBe("string");
  }
});

test("unknown registration codes use safe HTTP status fallbacks", () => {
  expect(registrationErrorMessage("UNKNOWN_CODE", 400, "en"))
    .toBe(registrationErrorMessage("INVALID_REGISTRATION_DATA", undefined, "en"));
  expect(registrationErrorMessage("UNKNOWN_CODE", 429, "en"))
    .toBe(registrationErrorMessage("REGISTRATION_RATE_LIMITED", undefined, "en"));
  expect(registrationErrorMessage("UNKNOWN_CODE", 500, "en"))
    .toBe(registrationErrorMessage("REGISTRATION_UNAVAILABLE", undefined, "en"));
});

test("registration helper posts the complete payload and returns the generic accepted response", async () => {
  let requestedUrl = "";
  let requestedBody: RegistrationPayload | undefined;
  const response = await postRegistration(payload, async (input, init) => {
    requestedUrl = String(input);
    requestedBody = JSON.parse(String(init?.body)) as RegistrationPayload;
    return new Response(JSON.stringify(REGISTRATION_REQUEST_ACCEPTED), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });

  expect(requestedUrl).toBe("/api/auth/register");
  expect(requestedBody).toEqual(payload);
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual(REGISTRATION_REQUEST_ACCEPTED);
});

test("registration helper clears its timeout after a successful request", async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let scheduledHandle: ReturnType<typeof setTimeout> | undefined;
  const clearedHandles: ReturnType<typeof setTimeout>[] = [];
  const observedSignal: { current: AbortSignal | null } = { current: null };
  let response: Response | undefined;

  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    const handle = originalSetTimeout(...args);
    scheduledHandle = handle;
    return handle;
  }) as typeof setTimeout;

  globalThis.clearTimeout = ((handle?: ReturnType<typeof setTimeout>) => {
    if (handle !== undefined) {
      clearedHandles.push(handle);
    }
    return originalClearTimeout(handle);
  }) as typeof clearTimeout;

  try {
    response = await postRegistration(payload, async (_input, init) => {
      observedSignal.current = init?.signal ?? null;
      return new Response(JSON.stringify(REGISTRATION_REQUEST_ACCEPTED), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }, 5);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }

  await new Promise<void>((resolve) => originalSetTimeout(resolve, 15));

  expect(response?.status).toBe(200);
  expect(scheduledHandle).toBeDefined();
  expect(clearedHandles).toContain(scheduledHandle);
  expect(observedSignal.current).not.toBeNull();
  expect(observedSignal.current?.aborted).toBe(false);
});

test("registration helper clears its timeout after a failed request", async () => {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let scheduledHandle: ReturnType<typeof setTimeout> | undefined;
  const clearedHandles: ReturnType<typeof setTimeout>[] = [];
  const observedSignal: { current: AbortSignal | null } = { current: null };
  let rejection: unknown;

  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    const handle = originalSetTimeout(...args);
    scheduledHandle = handle;
    return handle;
  }) as typeof setTimeout;

  globalThis.clearTimeout = ((handle?: ReturnType<typeof setTimeout>) => {
    if (handle !== undefined) {
      clearedHandles.push(handle);
    }
    return originalClearTimeout(handle);
  }) as typeof clearTimeout;

  try {
    await postRegistration(payload, async (_input, init) => {
      observedSignal.current = init?.signal ?? null;
      throw new Error("simulated request failure");
    }, 5);
  } catch (error) {
    rejection = error;
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }

  await new Promise<void>((resolve) => originalSetTimeout(resolve, 15));

  expect(rejection).toBeInstanceOf(Error);
  expect(scheduledHandle).toBeDefined();
  expect(clearedHandles).toContain(scheduledHandle);
  expect(observedSignal.current).not.toBeNull();
  expect(observedSignal.current?.aborted).toBe(false);
});

test("registration helper aborts requests after the configured timeout", async () => {
  const observedSignal: { current: AbortSignal | null } = { current: null };
  const pendingRequest = postRegistration(payload, (_input, init) => {
    observedSignal.current = init?.signal ?? null;
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new DOMException("Aborted", "AbortError"));
      }, { once: true });
    });
  }, 5);

  await expect(pendingRequest).rejects.toMatchObject({ name: "AbortError" });
  expect(observedSignal.current).not.toBeNull();
  expect(observedSignal.current?.aborted).toBe(true);
  expect(REGISTRATION_REQUEST_TIMEOUT_MS).toBe(30_000);
});

test("registration failure logging preserves distinct Rate Limit codes", () => {
  for (const code of [
    "RATE_LIMIT_CONFIGURATION_MISSING",
    "RATE_LIMIT_ENVIRONMENT_UNSUPPORTED",
    "RATE_LIMIT_NETWORK_ERROR",
    "RATE_LIMIT_SERVICE_ERROR",
    "RATE_LIMIT_INVALID_RESPONSE",
  ]) {
    expect(registrationFailureCode(new Error(code))).toBe(code);
  }
});

test("registration failure logging keeps unrelated failures generic and OTP codes intact", () => {
  expect(registrationFailureCode(new Error("DATABASE_ERROR"))).toBe("REGISTRATION_UNAVAILABLE");
  expect(registrationFailureCode(new Error("EMAIL_DELIVERY_FAILED"))).toBe("REGISTRATION_UNAVAILABLE");
  expect(registrationFailureCode(
    new Error("EMAIL_CONFIGURATION_MISSING"),
    "EMAIL_CONFIGURATION_MISSING",
  )).toBe("EMAIL_CONFIGURATION_MISSING");
});

test("registration failure logging does not expose sensitive error details", () => {
  const sensitiveError = new Error(
    "DATABASE_ERROR player@example.test test-turnstile-token private-secret",
  );
  const result = registrationFailureCode(sensitiveError);

  expect(result).toBe("REGISTRATION_UNAVAILABLE");
  expect(result).not.toContain("player@example.test");
  expect(result).not.toContain("test-turnstile-token");
  expect(result).not.toContain("private-secret");
});
