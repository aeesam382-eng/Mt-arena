import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STAGING_ENDPOINT = "ep-weathered-credit-bhnuahes";
const PRODUCTION_ENDPOINT = "ep-crimson-dawn-bh3dhv4j";

function normalizeHostname(hostname: string): string {
  const firstDot = hostname.indexOf(".");
  const firstLabel = firstDot === -1 ? hostname : hostname.slice(0, firstDot);
  const suffix = firstDot === -1 ? "" : hostname.slice(firstDot);

  return firstLabel.replace(/-pooler$/, "") + suffix;
}

function endpointId(hostname: string): string {
  return hostname.split(".")[0] ?? "";
}

function getHostname(value: string | undefined): string | null {
  if (!value) return null;

  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

export async function GET() {
  // Hard boundary: this diagnostic must never run outside staging Preview.
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "staging"
  ) {
    return new NextResponse(null, {
      status: 404,
      headers: { "Cache-Control": "no-store, private" },
    });
  }

  const databaseUrlHostnameRaw = getHostname(process.env.DATABASE_URL);
  const directUrlHostnameRaw = getHostname(process.env.DIRECT_URL);

  const databaseUrlHostnameNormalized = databaseUrlHostnameRaw
    ? normalizeHostname(databaseUrlHostnameRaw)
    : null;
  const directUrlHostnameNormalized = directUrlHostnameRaw
    ? normalizeHostname(directUrlHostnameRaw)
    : null;

  const databaseEndpoint = databaseUrlHostnameNormalized
    ? endpointId(databaseUrlHostnameNormalized)
    : null;
  const directEndpoint = directUrlHostnameNormalized
    ? endpointId(directUrlHostnameNormalized)
    : null;

  const matchesStaging =
    databaseEndpoint === STAGING_ENDPOINT &&
    directEndpoint === STAGING_ENDPOINT;

  const matchesProduction =
    databaseEndpoint === PRODUCTION_ENDPOINT ||
    directEndpoint === PRODUCTION_ENDPOINT;

  return NextResponse.json(
    {
      environment: process.env.VERCEL_ENV,
      branch: process.env.VERCEL_GIT_COMMIT_REF,
      databaseUrlHostnameRaw,
      databaseUrlHostnameNormalized,
      directUrlHostnameRaw,
      directUrlHostnameNormalized,
      matchesStaging,
      matchesProduction,
    },
    {
      headers: { "Cache-Control": "no-store, private" },
    }
  );
}
