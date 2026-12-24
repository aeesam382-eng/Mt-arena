import { NextResponse } from "next/server";
import { endSession } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };

  const origin = request.headers.get("origin");

  if (origin !== null) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return NextResponse.json(
          { code: "INVALID_ORIGIN" },
          { status: 403, headers },
        );
      }
    } catch {
      return NextResponse.json(
        { code: "INVALID_ORIGIN" },
        { status: 403, headers },
      );
    }
  }

  try {
    await endSession();

    return NextResponse.json(
      { status: "SIGNED_OUT" },
      { status: 200, headers },
    );
  } catch {
    return NextResponse.json(
      { code: "LOGOUT_FAILED" },
      { status: 503, headers },
    );
  }
}