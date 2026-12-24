import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth-session";
import { isLanguage, type Language } from "@/lib/i18n";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANGUAGE_COOKIE = "mtarena_language";
const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function jsonResponse(
  body: Record<string, string>,
  status: number,
  language?: Language,
) {
  const response = NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

  if (language) {
    response.cookies.set(LANGUAGE_COOKIE, language, {
      path: "/",
      maxAge: LANGUAGE_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  return response;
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

  try {
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return jsonResponse({ code: "INVALID_LANGUAGE" }, 400);
    }

    if (
      body === null ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return jsonResponse({ code: "INVALID_LANGUAGE" }, 400);
    }

    const languageValue = (body as { language?: unknown }).language;

    if (!isLanguage(languageValue)) {
      return jsonResponse({ code: "INVALID_LANGUAGE" }, 400);
    }

    const language = languageValue;
    const user = await getCurrentUser();

    if (!user) {
      return jsonResponse(
        { status: "GUEST_PREFERENCE_SAVED" },
        200,
        language,
      );
    }

    const updatedCount = await prisma.$executeRaw`
      UPDATE "User"
      SET "preferredLanguage" = ${language}::"UserLanguage"
      WHERE "id" = ${user.id}
    `;

    if (updatedCount !== 1) {
      return jsonResponse(
        { code: "LANGUAGE_SAVE_FAILED" },
        503,
      );
    }

    return jsonResponse(
      { status: "LANGUAGE_SAVED" },
      200,
      language,
    );
  } catch {
    return jsonResponse(
      { code: "LANGUAGE_SAVE_FAILED" },
      503,
    );
  }
}