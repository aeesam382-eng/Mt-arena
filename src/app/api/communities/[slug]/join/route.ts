import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { apiMessage } from "@/lib/api-localized-messages";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 8 * 1024;
const playerIdPattern = /^\d{5,20}$/;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
) {
  return NextResponse.json(body, {
    status,
    headers: NO_STORE_HEADERS,
  });
}

async function readJsonBody(
  request: NextRequest,
): Promise<
  | { kind: "ok"; body: unknown }
  | { kind: "too-large" }
  | { kind: "invalid" }
> {
  const reader = request.body?.getReader();

  if (!reader) {
    return { kind: "invalid" };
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

      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return { kind: "too-large" };
      }

      chunks.push(value);
    }
  } catch {
    return { kind: "invalid" };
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
    return {
      kind: "ok",
      body: JSON.parse(new TextDecoder().decode(bytes)),
    };
  } catch {
    return { kind: "invalid" };
  }
}

function isPlayerIdUniqueConstraint(error: unknown): boolean {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== "P2002" ||
    !("meta" in error) ||
    typeof error.meta !== "object" ||
    error.meta === null ||
    !("target" in error.meta) ||
    !Array.isArray(error.meta.target)
  ) {
    return false;
  }

  const target = error.meta.target.filter(
    (field): field is string => typeof field === "string",
  );

  const gamePlayerConstraint =
    target.includes("gameSlug") &&
    target.includes("playerId");

  const communityPlayerConstraint =
    target.includes("communityId") &&
    target.includes("playerId");

  return gamePlayerConstraint || communityPlayerConstraint;
}

export async function POST(
  request: NextRequest,
  { params }: { params: { slug: string } },
) {
  try {
    const origin = request.headers.get("origin");

    if (origin) {
      try {
        if (new URL(origin).origin !== request.nextUrl.origin) {
          return jsonResponse(
            { code: "INVALID_ORIGIN" },
            403,
          );
        }
      } catch {
        return jsonResponse(
          { code: "INVALID_ORIGIN" },
          403,
        );
      }
    }

    const user = await getCurrentUser();

    if (!user) {
      return jsonResponse(
        { error: await apiMessage("JOIN_AUTH_REQUIRED") },
        401,
      );
    }

    const contentLength = request.headers.get("content-length");

    if (contentLength !== null) {
      const declaredLength = Number(contentLength);

      if (
        Number.isFinite(declaredLength) &&
        declaredLength > MAX_REQUEST_BYTES
      ) {
        return jsonResponse(
          { error: await apiMessage("JOIN_REQUEST_TOO_LARGE") },
          413,
        );
      }
    }

    const parsedBody = await readJsonBody(request);

    if (parsedBody.kind === "too-large") {
      return jsonResponse(
        { error: await apiMessage("JOIN_REQUEST_TOO_LARGE") },
        413,
      );
    }

    if (
      parsedBody.kind !== "ok" ||
      typeof parsedBody.body !== "object" ||
      parsedBody.body === null ||
      Array.isArray(parsedBody.body)
    ) {
      return jsonResponse(
        { error: await apiMessage("JOIN_REQUEST_INVALID") },
        400,
      );
    }

    const body = parsedBody.body as { playerId?: unknown };

    const community = await prisma.community.findFirst({
      where: { slug: params.slug },
      select: {
        id: true,
        slug: true,
        isEnabled: true,
        isRegistrationOpen: true,
        game: {
          select: {
            slug: true,
            isEnabled: true,
          },
        },
      },
    });

    if (
      !community ||
      !community.isEnabled ||
      !community.game.isEnabled
    ) {
      return jsonResponse(
        { error: await apiMessage("JOIN_COMMUNITY_UNAVAILABLE") },
        404,
      );
    }

    const existingMembership =
      await prisma.communityMember.findUnique({
        where: {
          userId_communityId: {
            userId: user.id,
            communityId: community.id,
          },
        },
        select: { status: true },
      });

    if (
      existingMembership &&
      ["SUSPENDED", "LEFT"].includes(existingMembership.status)
    ) {
      return jsonResponse(
        {
          error: await apiMessage(
            "JOIN_MEMBERSHIP_STATE_BLOCKED",
          ),
        },
        409,
      );
    }

    if (!community.isRegistrationOpen) {
      await prisma.communityMember.upsert({
        where: {
          userId_communityId: {
            userId: user.id,
            communityId: community.id,
          },
        },
        create: {
          userId: user.id,
          communityId: community.id,
          status: "PENDING",
        },
        update: {},
      });

      return jsonResponse(
        {
          status:
            existingMembership?.status === "ACTIVE"
              ? "ALREADY_MEMBER"
              : "WAITLISTED",
        },
        200,
      );
    }

    const playerId = String(body.playerId ?? "").trim();

    if (!playerIdPattern.test(playerId)) {
      return jsonResponse(
        { error: await apiMessage("JOIN_PLAYER_ID_INVALID") },
        400,
      );
    }

    await prisma.$transaction(async (tx) => {
      const currentProfile =
        await tx.playerGameProfile.findUnique({
          where: {
            userId_gameSlug: {
              userId: user.id,
              gameSlug: community.game.slug,
            },
          },
          select: {
            communityId: true,
            playerId: true,
          },
        });

      if (
        currentProfile &&
        (
          currentProfile.communityId !== community.id ||
          currentProfile.playerId !== playerId
        )
      ) {
        throw new Error("PLAYER_PROFILE_CONFLICT");
      }

      if (!currentProfile) {
        await tx.playerGameProfile.create({
          data: {
            userId: user.id,
            gameSlug: community.game.slug,
            playerId,
            communityId: community.id,
            isVerified: false,
          },
        });
      }

      await tx.communityMember.upsert({
        where: {
          userId_communityId: {
            userId: user.id,
            communityId: community.id,
          },
        },
        create: {
          userId: user.id,
          communityId: community.id,
          status: "ACTIVE",
        },
        update: {
          status: "ACTIVE",
        },
      });
    });

    return jsonResponse({ status: "JOINED" }, 200);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "PLAYER_PROFILE_CONFLICT"
    ) {
      return jsonResponse(
        {
          error: await apiMessage(
            "JOIN_PLAYER_PROFILE_CONFLICT",
          ),
        },
        409,
      );
    }

    if (isPlayerIdUniqueConstraint(error)) {
      return jsonResponse(
        { error: await apiMessage("JOIN_PLAYER_ID_TAKEN") },
        409,
      );
    }

    return jsonResponse(
      { error: await apiMessage("JOIN_UNAVAILABLE") },
      503,
    );
  }
}
