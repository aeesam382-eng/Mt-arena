import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonResponse(
  body: Record<string, string | boolean>,
  status = 200,
) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return jsonResponse({ code: "PRESENCE_AUTH_REQUIRED" }, 401);
  }

  return jsonResponse({ hidePresence: user.hidePresence });
}

export async function PATCH(request: NextRequest) {
  const origin = request.headers.get("origin");

  if (origin !== null) {
    let originMatches = false;

    try {
      originMatches =
        new URL(origin).origin === new URL(request.url).origin;
    } catch {
      originMatches = false;
    }

    if (!originMatches) {
      return jsonResponse({ code: "INVALID_ORIGIN" }, 403);
    }
  }

  const user = await getCurrentUser();

  if (!user) {
    return jsonResponse({ code: "PRESENCE_AUTH_REQUIRED" }, 401);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return jsonResponse({ code: "INVALID_PRESENCE_VISIBILITY" }, 400);
  }

  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof (body as { hidePresence?: unknown }).hidePresence !== "boolean"
  ) {
    return jsonResponse({ code: "INVALID_PRESENCE_VISIBILITY" }, 400);
  }

  const hidePresence = (body as { hidePresence: boolean }).hidePresence;

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { hidePresence },
    });
  } catch {
    return jsonResponse(
      { code: "PRESENCE_VISIBILITY_SAVE_FAILED" },
      503,
    );
  }

  return jsonResponse({ hidePresence });
}