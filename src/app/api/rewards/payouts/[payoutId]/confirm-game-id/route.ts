import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: { payoutId: string } }) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isValidCsrfRequest(request)) {
    return NextResponse.json(
      { error: "INVALID_CSRF_REQUEST" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const item = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id"
        FROM "reward_payout_items"
        WHERE "id" = ${params.payoutId}
        FOR UPDATE
      `;

      const payout = await tx.rewardPayoutItem.findUnique({
        where: { id: params.payoutId },
      });

      if (!payout || payout.userId !== user.id) {
        throw new Error("PAYOUT_NOT_FOUND");
      }

      if (payout.assetType !== "GAME_CURRENCY" || payout.status !== "PREPARED") {
        throw new Error("PAYOUT_NOT_CONFIRMABLE");
      }

      if (!payout.gameProfileId) {
        throw new Error("GAME_PROFILE_REQUIRED");
      }

      const profile = await tx.playerGameProfile.findUnique({
        where: { id: payout.gameProfileId },
        include: {
          community: {
            select: {
              id: true,
              game: {
                select: { slug: true },
              },
            },
          },
        },
      });

      if (!profile || profile.userId !== user.id || !profile.isVerified) {
        throw new Error("VERIFIED_GAME_PROFILE_REQUIRED");
      }

      if (
        profile.communityId !== payout.communityId ||
        profile.gameSlug !== profile.community.game.slug
      ) {
        throw new Error("GAME_PROFILE_SCOPE_MISMATCH");
      }

      if (
        payout.gamePlayerIdSnapshot &&
        payout.gamePlayerIdSnapshot !== profile.playerId
      ) {
        throw new Error("GAME_ID_CHANGED_CONTACT_SUPPORT");
      }

      return tx.rewardPayoutItem.update({
        where: { id: payout.id },
        data: {
          gamePlayerIdSnapshot: profile.playerId,
          gamePlayerIdConfirmedAt: new Date(),
        },
      });
    }, { isolationLevel: "Serializable" });

    return NextResponse.json(
      { payout: item },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const code = error instanceof Error
      ? error.message
      : "GAME_ID_CONFIRMATION_FAILED";

    const status = code === "PAYOUT_NOT_FOUND"
      ? 404
      : 409;

    return NextResponse.json(
      { error: code },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  }
}
