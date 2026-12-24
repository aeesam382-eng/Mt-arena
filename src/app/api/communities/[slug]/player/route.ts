import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { apiMessage } from "@/lib/api-localized-messages";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BODY_BYTES = 8 * 1024;
const MAX_IN_GAME_NAME_LENGTH = 40;

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

function methodNotAllowed() {
  return NextResponse.json(
    { code: "METHOD_NOT_ALLOWED" },
    {
      status: 405,
      headers: {
        "Cache-Control": "no-store",
        Allow: "PATCH",
      },
    },
  );
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function readJsonBody(
  request: NextRequest,
): Promise<
  | { ok: true; value: unknown }
  | { ok: false; tooLarge: boolean }
> {
  const contentLength = request.headers.get("content-length");

  if (
    contentLength &&
    /^\d+$/.test(contentLength) &&
    Number(contentLength) > MAX_REQUEST_BODY_BYTES
  ) {
    return { ok: false, tooLarge: true };
  }

  const reader = request.body?.getReader();

  if (!reader) {
    return { ok: false, tooLarge: false };
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_REQUEST_BODY_BYTES) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, tooLarge: true };
      }

      chunks.push(value);
    }
  } catch {
    return { ok: false, tooLarge: false };
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;

  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder("utf-8", {
      fatal: true,
    }).decode(bytes);

    return {
      ok: true,
      value: JSON.parse(text),
    };
  } catch {
    return { ok: false, tooLarge: false };
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { slug: string } },
) {
  try {
    const origin = request.headers.get("origin");

    if (origin && origin !== request.nextUrl.origin) {
      return jsonResponse(
        { code: "INVALID_ORIGIN" },
        403,
      );
    }

    const user = await getCurrentUser();

    if (!user) {
      return jsonResponse(
        { error: await apiMessage("JOIN_AUTH_REQUIRED") },
        401,
      );
    }

    const bodyResult = await readJsonBody(request);

    if (!bodyResult.ok) {
      return jsonResponse(
        {
          error: await apiMessage(
            bodyResult.tooLarge
              ? "JOIN_REQUEST_TOO_LARGE"
              : "JOIN_REQUEST_INVALID",
          ),
        },
        400,
      );
    }

    const body = bodyResult.value;

    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body)
    ) {
      return jsonResponse(
        { error: await apiMessage("JOIN_REQUEST_INVALID") },
        400,
      );
    }

    const inGameNameValue = (
      body as Record<string, unknown>
    ).inGameName;

    if (typeof inGameNameValue !== "string") {
      return jsonResponse(
        { error: await apiMessage("JOIN_REQUEST_INVALID") },
        400,
      );
    }

    const inGameName = inGameNameValue.trim();
    const nameLength = Array.from(inGameName).length;

    if (
      nameLength < 1 ||
      nameLength > MAX_IN_GAME_NAME_LENGTH ||
      /[\u0000-\u001f\u007f]/.test(inGameName)
    ) {
      return jsonResponse(
        { error: await apiMessage("JOIN_REQUEST_INVALID") },
        400,
      );
    }

    const community = await prisma.community.findFirst({
      where: { slug: params.slug },
      select: {
        id: true,
        isEnabled: true,
        game: {
          select: { isEnabled: true },
        },
      },
    });

    if (
      !community ||
      !community.isEnabled ||
      !community.game.isEnabled
    ) {
      return jsonResponse(
        {
          error: await apiMessage(
            "JOIN_COMMUNITY_UNAVAILABLE",
          ),
        },
        404,
      );
    }

    const membership = await prisma.communityMember.findUnique({
      where: {
        userId_communityId: {
          userId: user.id,
          communityId: community.id,
        },
      },
      select: { status: true },
    });

    if (membership?.status !== "ACTIVE") {
      return jsonResponse(
        {
          error: await apiMessage(
            "JOIN_MEMBERSHIP_STATE_BLOCKED",
          ),
        },
        403,
      );
    }

    const profile = await prisma.playerGameProfile.findUnique({
      where: {
        userId_communityId: {
          userId: user.id,
          communityId: community.id,
        },
      },
      select: { id: true },
    });

    if (!profile) {
      return jsonResponse(
        {
          error: await apiMessage(
            "JOIN_PLAYER_PROFILE_CONFLICT",
          ),
        },
        404,
      );
    }

    await prisma.playerGameProfile.update({
      where: {
        id: profile.id,
        userId: user.id,
        communityId: community.id,
      },
      data: { inGameName },
      select: { id: true },
    });

    return jsonResponse(
      {
        status: "UPDATED",
        inGameName,
      },
      200,
    );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return jsonResponse(
        {
          error: await apiMessage(
            "JOIN_PLAYER_PROFILE_CONFLICT",
          ),
        },
        409,
      );
    }

    return jsonResponse(
      {
        error: await apiMessage("JOIN_UNAVAILABLE"),
      },
      503,
    );
  }
}

export async function GET() {
  return methodNotAllowed();
}

export async function POST() {
  return methodNotAllowed();
}

export async function PUT() {
  return methodNotAllowed();
}

export async function DELETE() {
  return methodNotAllowed();
}