import { createHash, createHmac, randomInt, randomBytes, timingSafeEqual } from "node:crypto";

const OTP_TTL_SECONDS = 10 * 60;
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const MAX_OTP_ATTEMPTS = 5;

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error("AUTH_CONFIGURATION_MISSING");
  return value;
}

export type OtpEmailErrorCode =
  | "EMAIL_TEST_MODE_REQUIRED"
  | "EMAIL_TEST_RECIPIENT_NOT_ALLOWED"
  | "EMAIL_CONFIGURATION_MISSING"
  | "EMAIL_DELIVERY_FAILED";

export class OtpEmailError extends Error {
  constructor(public readonly code: OtpEmailErrorCode) {
    super(code);
    this.name = "OtpEmailError";
  }
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function makeOtp(email: string, purpose: "REGISTER" | "LOGIN") {
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const secret = requiredEnv("AUTH_OTP_SECRET");
  const codeHash = createHmac("sha256", secret)
    .update(purpose + ":" + normalizeEmail(email) + ":" + code)
    .digest("hex");
  return { code, codeHash, expiresAt: new Date(Date.now() + OTP_TTL_SECONDS * 1000) };
}

export function verifyOtpHash(email: string, purpose: "REGISTER" | "LOGIN", code: string, storedHash: string): boolean {
  const expected = createHmac("sha256", requiredEnv("AUTH_OTP_SECRET"))
    .update(purpose + ":" + normalizeEmail(email) + ":" + code)
    .digest();
  const actual = Buffer.from(storedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createSessionToken() {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  return { token, tokenHash, expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000) };
}

export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const authLimits = {
  otpTtlSeconds: OTP_TTL_SECONDS,
  sessionTtlSeconds: SESSION_TTL_SECONDS,
  maxOtpAttempts: MAX_OTP_ATTEMPTS,
};

type RateLimitBucket = { count: number; resetAt: number };
const ciRateLimitBuckets = new Map<string, RateLimitBucket>();

function enforceCiRateLimit(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();

  // Prune expired keys so a long-running CI server does not retain stale entries.
  for (const [bucketKey, bucket] of ciRateLimitBuckets) {
    if (bucket.resetAt <= now) ciRateLimitBuckets.delete(bucketKey);
  }

  const current = ciRateLimitBuckets.get(key);
  if (!current || current.resetAt <= now) {
    ciRateLimitBuckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }

  current.count += 1;
  return current.count <= limit;
}

function rateLimitKeyPrefix(): string {
  const vercelEnv = process.env.VERCEL_ENV;

  // Preserve the existing production namespace byte-for-byte.
  if (vercelEnv === "production") return "mtarena:auth:";

  // Preserve the dedicated staging Preview namespace.
  if (vercelEnv === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "staging") {
    return "mtarena:staging:auth:";
  }

  // Other Preview deployments use an isolated Preview namespace.
  if (vercelEnv === "preview") return "mtarena:preview:auth:";

  // Local development is isolated and must never fall back to Production.
  if (!vercelEnv && process.env.NODE_ENV === "development") {
    return "mtarena:development:auth:";
  }

  throw new Error("RATE_LIMIT_ENVIRONMENT_UNSUPPORTED");
}

export async function enforceRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<boolean> {
  // The in-memory limiter is explicitly opt-in for GitHub Actions E2E only.
  if (
    process.env.CI === "true" &&
    process.env.AUTH_RATE_LIMIT_MODE === "ci-memory"
  ) {
    return enforceCiRateLimit(key, limit, windowSeconds);
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error("RATE_LIMIT_CONFIGURATION_MISSING");
  }

  // Resolve the environment before entering the network error handler.
  // This preserves RATE_LIMIT_ENVIRONMENT_UNSUPPORTED.
  const keyPrefix = rateLimitKeyPrefix();

  const script =
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n";

  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "EVAL",
        script,
        "1",
        keyPrefix + key,
        String(windowSeconds),
      ]),
      cache: "no-store",
    });
  } catch {
    throw new Error("RATE_LIMIT_NETWORK_ERROR");
  }

  if (!response.ok) {
    throw new Error("RATE_LIMIT_SERVICE_ERROR");
  }

  let data: { result?: number };

  try {
    data = (await response.json()) as { result?: number };
  } catch {
    throw new Error("RATE_LIMIT_INVALID_RESPONSE");
  }

  if (typeof data.result !== "number") {
    throw new Error("RATE_LIMIT_INVALID_RESPONSE");
  }

  return data.result <= limit;
}

export async function verifyTurnstile(token: string, remoteIp?: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || !token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", body, cache: "no-store",
  });
  if (!response.ok) return false;
  const result = await response.json() as { success?: boolean };
  return result.success === true;
}

export async function sendOtpEmail(email: string, code: string, purpose: "REGISTER" | "LOGIN"): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const testMode = process.env.RESEND_TEST_MODE === "true";
  const allowedRecipient = process.env.RESEND_ALLOWED_RECIPIENT;
  const isProduction = process.env.VERCEL_ENV === "production";
  const configuredSender = process.env.AUTH_EMAIL_FROM?.trim() || process.env.RESEND_FROM_EMAIL?.trim();
  const from = configuredSender || (testMode ? "onboarding@resend.dev" : "");

  if (!isProduction && !testMode) throw new OtpEmailError("EMAIL_TEST_MODE_REQUIRED");
  if (testMode && (!allowedRecipient || normalizeEmail(email) !== normalizeEmail(allowedRecipient))) {
    throw new OtpEmailError("EMAIL_TEST_RECIPIENT_NOT_ALLOWED");
  }
  if (!apiKey || !from) throw new OtpEmailError("EMAIL_CONFIGURATION_MISSING");

  const subject = purpose === "REGISTER" ? "Verify your MT ARENA account" : "Your MT ARENA login code";
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [normalizeEmail(email)],
        subject,
        text: "Your MT ARENA verification code is " + code + ". It expires in 10 minutes. If you did not request this code, you can ignore this email.",
      }),
      cache: "no-store",
    });
    if (!response.ok) throw new OtpEmailError("EMAIL_DELIVERY_FAILED");
  } catch (error) {
    if (error instanceof OtpEmailError) throw error;
    throw new OtpEmailError("EMAIL_DELIVERY_FAILED");
  }
}
