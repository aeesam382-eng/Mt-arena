import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const endpoints = {
  staging:
    "ep-weathered-credit-bhnuahes.c-10.eu-central-1.aws.neon.tech",
  production:
    "ep-crimson-dawn-bh3dhv4j.c-10.eu-central-1.aws.neon.tech",
} as const;

function identifyTarget(value: string | undefined) {
  if (!value) return "invalid";

  try {
    const hostname = new URL(value).hostname.toLowerCase().replace(/-pooler(?=\.|$)/, "");

    if (hostname === endpoints.staging) return "staging";
    if (hostname === endpoints.production) return "production";

    return "unmatched";
  } catch {
    return "invalid";
  }
}

export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") {
    return new NextResponse(null, { status: 404 });
  }

  const result = {
    DATABASE_URL: identifyTarget(process.env.DATABASE_URL),
    DIRECT_URL: identifyTarget(process.env.DIRECT_URL),
  };

  console.info("[preview-db-target-check]", result);

  return new NextResponse(null, { status: 204 });
}
