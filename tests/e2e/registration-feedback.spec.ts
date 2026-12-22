import { expect, test } from "@playwright/test";
import {
  postRegistration,
  registrationErrorMessage,
  REGISTRATION_REQUEST_ACCEPTED,
  REGISTRATION_REQUEST_TIMEOUT_MS,
  RegistrationPayload,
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
  expect(registrationErrorMessage("INVALID_REGISTRATION_DATA")).toBe("راجع البيانات المدخلة وحاول مجدداً.");
  expect(registrationErrorMessage("TURNSTILE_FAILED")).toBe("تعذر التحقق الأمني. أعد المحاولة.");
  expect(registrationErrorMessage("REGISTRATION_RATE_LIMITED", 429)).toContain("حد المحاولات");
  expect(registrationErrorMessage("REGISTRATION_UNAVAILABLE", 503)).toContain("حالياً");
  expect(registrationErrorMessage("UNKNOWN_INTERNAL_CODE", 500)).toBe("تعذر إكمال الطلب حالياً. حاول لاحقاً.");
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

test("registration failure logging preserves distinct Rate Limit codes", async () => {
  const { registrationFailureCode } = await import("../../src/lib/registration-feedback");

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

test("registration failure logging keeps unrelated failures generic and OTP codes intact", async () => {
  const { registrationFailureCode } = await import("../../src/lib/registration-feedback");

  expect(registrationFailureCode(new Error("DATABASE_ERROR"))).toBe("REGISTRATION_UNAVAILABLE");
  expect(registrationFailureCode(new Error("EMAIL_DELIVERY_FAILED"))).toBe("REGISTRATION_UNAVAILABLE");
  expect(registrationFailureCode(
    new Error("EMAIL_CONFIGURATION_MISSING"),
    "EMAIL_CONFIGURATION_MISSING",
  )).toBe("EMAIL_CONFIGURATION_MISSING");
});
