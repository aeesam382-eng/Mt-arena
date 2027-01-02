import { expect, test } from "@playwright/test";
import { enforceRateLimit } from "../../src/lib/auth-security";

const mutableEnv = process.env as Record<string, string | undefined>;

const envKeys = [
  "VERCEL_ENV",
  "VERCEL_GIT_COMMIT_REF",
  "NODE_ENV",
  "CI",
  "AUTH_RATE_LIMIT_MODE",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
] as const;

async function withIsolatedEnvironment(
  values: Partial<Record<(typeof envKeys)[number], string | undefined>>,
  run: () => Promise<void>,
) {
  const previous = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  try {
    for (const key of envKeys) {
      const value = values[key];
      if (value === undefined) delete mutableEnv[key];
      else mutableEnv[key] = value;
    }
    await run();
  } finally {
    for (const key of envKeys) {
      const value = previous[key];
      if (value === undefined) delete mutableEnv[key];
      else mutableEnv[key] = value;
    }
    globalThis.fetch = originalFetch;
  }
}

function mockRedisRequest(captured: string[]) {
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    captured.push(String(init?.body));
    return new Response(JSON.stringify({ result: 1 }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

test.describe("environment-isolated Redis rate-limit keys", () => {
  test("Production retains the exact legacy key prefix", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "production",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      const requests: string[] = [];
      mockRedisRequest(requests);
      await expect(enforceRateLimit("login-email:user@example.test", 5, 900)).resolves.toBe(true);
      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain('"mtarena:auth:login-email:user@example.test"');
      expect(requests[0]).not.toContain("mtarena:staging:");
    });
  });

  test("the staging Preview branch uses only the staging namespace", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "preview",
      VERCEL_GIT_COMMIT_REF: "staging",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      const requests: string[] = [];
      mockRedisRequest(requests);
      await expect(enforceRateLimit("login-email:user@example.test", 5, 900)).resolves.toBe(true);
      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain('"mtarena:staging:auth:login-email:user@example.test"');
      expect(requests[0]).not.toContain('"mtarena:auth:login-email:user@example.test"');
    });
  });

  test("a public Preview branch uses only the isolated Preview namespace", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "preview",
      VERCEL_GIT_COMMIT_REF: "feature/other",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      const requests: string[] = [];
      mockRedisRequest(requests);
      await expect(enforceRateLimit("login-email:user@example.test", 5, 900)).resolves.toBe(true);
      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain('"mtarena:preview:auth:login-email:user@example.test"');
      expect(requests[0]).not.toContain('"mtarena:auth:login-email:user@example.test"');
      expect(requests[0]).not.toContain('"mtarena:staging:auth:login-email:user@example.test"');
    });
  });

  test("an unknown deployment environment fails closed even when Redis is configured", async () => {
    await withIsolatedEnvironment({
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        return new Response(JSON.stringify({ result: 1 }), { status: 200 });
      }) as typeof fetch;
      await expect(enforceRateLimit("verify:user@example.test", 10, 900))
        .rejects.toThrow("RATE_LIMIT_ENVIRONMENT_UNSUPPORTED");
      expect(calls).toBe(0);
    });
  });

  test("unsupported environment is not reclassified as a network error", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "unknown",
      VERCEL_GIT_COMMIT_REF: "feature/other",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      globalThis.fetch = (async () => {
        throw new Error("fetch must not run for an unsupported environment");
      }) as typeof fetch;
      await expect(enforceRateLimit("unsupported-env", 5, 900))
        .rejects.toThrow("RATE_LIMIT_ENVIRONMENT_UNSUPPORTED");
    });
  });

  test("Redis fetch failures use the network error code", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "production",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      globalThis.fetch = (async () => {
        throw new Error("simulated network failure");
      }) as typeof fetch;
      await expect(enforceRateLimit("network-failure", 5, 900))
        .rejects.toThrow("RATE_LIMIT_NETWORK_ERROR");
    });
  });

  test("Redis HTTP failures use the service error code", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "production",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      globalThis.fetch = (async () => new Response("unavailable", { status: 503 })) as typeof fetch;
      await expect(enforceRateLimit("service-failure", 5, 900))
        .rejects.toThrow("RATE_LIMIT_SERVICE_ERROR");
    });
  });

  test("invalid Redis JSON uses the invalid response error code", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "production",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      globalThis.fetch = (async () => new Response("not-json", { status: 200 })) as typeof fetch;
      await expect(enforceRateLimit("invalid-response", 5, 900))
        .rejects.toThrow("RATE_LIMIT_INVALID_RESPONSE");
    });
  });

  test("a Redis response without a numeric result is invalid", async () => {
    await withIsolatedEnvironment({
      VERCEL_ENV: "production",
      NODE_ENV: "production",
      UPSTASH_REDIS_REST_URL: "https://redis.example.invalid",
      UPSTASH_REDIS_REST_TOKEN: "test-token",
    }, async () => {
      globalThis.fetch = (async () => new Response(JSON.stringify({ result: "1" }), { status: 200 })) as typeof fetch;
      await expect(enforceRateLimit("invalid-result", 5, 900))
        .rejects.toThrow("RATE_LIMIT_INVALID_RESPONSE");
    });
  });

  test("CI memory mode remains isolated from external Redis", async () => {
    await withIsolatedEnvironment({
      CI: "true",
      AUTH_RATE_LIMIT_MODE: "ci-memory",
      VERCEL_ENV: undefined,
      NODE_ENV: "test",
    }, async () => {
      let calls = 0;
      globalThis.fetch = (async () => {
        calls += 1;
        throw new Error("Redis must not be contacted in CI memory mode");
      }) as typeof fetch;
      await expect(enforceRateLimit("ci-memory-isolated", 1, 60)).resolves.toBe(true);
      expect(calls).toBe(0);
    });
  });
});
