import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 5;

const noStoreHeaders = {
  "Cache-Control": "no-store, max-age=0",
};

function isAuthorized(request: Request): boolean {
  const expectedToken = process.env.HEALTH_CHECK_TOKEN;
  const authorization = request.headers.get("authorization");

  if (!expectedToken || !authorization?.startsWith("Bearer ")) {
    return false;
  }

  const providedToken = authorization.slice("Bearer ".length);
  const expected = Buffer.from(expectedToken, "utf8");
  const provided = Buffer.from(providedToken, "utf8");

  return (
    expected.length === provided.length &&
    timingSafeEqual(expected, provided)
  );
}

export async function GET(request: Request) {
  if (
    process.env.VERCEL_ENV !== "preview" ||
    process.env.VERCEL_GIT_COMMIT_REF !== "staging"
  ) {
    return NextResponse.json(
      { status: "NOT_AVAILABLE" },
      { status: 404, headers: noStoreHeaders },
    );
  }

  if (!isAuthorized(request)) {
    return NextResponse.json(
      { status: "NOT_AVAILABLE" },
      { status: 404, headers: noStoreHeaders },
    );
  }

  try {
    await prisma.$queryRaw`SELECT 1`;

    return NextResponse.json(
      { status: "DB_CONNECTED", environment: "staging" },
      { status: 200, headers: noStoreHeaders },
    );
  } catch {
    return NextResponse.json(
      { status: "DB_ERROR", environment: "staging" },
      { status: 503, headers: noStoreHeaders },
    );
  }
}
