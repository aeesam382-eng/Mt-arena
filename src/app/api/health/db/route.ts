import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  // This diagnostic is intentionally limited to the staging Preview deployment.
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "staging"
  ) {
    return NextResponse.json({ status: "NOT_AVAILABLE" }, { status: 404 });
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "DB_CONNECTED", environment: "staging" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    // Never return connection strings, credentials, hostnames, or raw database errors.
    return NextResponse.json(
      { status: "DB_ERROR", environment: "staging" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
