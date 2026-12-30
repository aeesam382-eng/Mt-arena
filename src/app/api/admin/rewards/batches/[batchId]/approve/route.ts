import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { appendPayoutAuditLog } from "@/lib/rewards/audit-log";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: {
    batchId: string;
  };
};

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json(
    { error: code },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  const actor = await getCurrentUser();

  if (!actor) {
    return errorResponse("UNAUTHENTICATED", 401);
  }

  if (!isValidCsrfRequest(request)) {
    return errorResponse("INVALID_CSRF_REQUEST", 403);
  }

  const batchId = params.batchId?.trim();

  if (!batchId) {
    return errorResponse("INVALID_PAYOUT_BATCH", 400);
  }

  try {
    const batch = await prisma.$transaction(
      async (tx) => {
        // Lock and verify the single platform owner inside this transaction.
        const owners = await tx.$queryRaw<Array<{ user_id: string }>>`
          SELECT user_id
          FROM platform_owners
          WHERE singleton = TRUE
          FOR UPDATE
        `;

        if (owners.length !== 1) {
          throw new Error("PLATFORM_OWNER_NOT_CONFIGURED");
        }

        const platformOwnerUserId = owners[0].user_id;

        if (platformOwnerUserId !== actor.id) {
          throw new Error("PAYOUT_EXECUTOR_NOT_CURRENT_OWNER");
        }

        // Lock the batch before reading its current state.
        const lockedBatches = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id
          FROM reward_payout_batches
          WHERE id = ${batchId}
          FOR UPDATE
        `;

        if (lockedBatches.length !== 1) {
          throw new Error("PAYOUT_BATCH_NOT_FOUND");
        }

        // Lock every item in a stable order to prevent concurrent changes.
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT id
          FROM reward_payout_items
          WHERE batch_id = ${batchId}
          ORDER BY id
          FOR UPDATE
        `;

        const current = await tx.rewardPayoutBatch.findUnique({
          where: { id: batchId },
          include: {
            items: {
              orderBy: { id: "asc" },
              include: {
                gameProfile: {
                  select: {
                    userId: true,
                    communityId: true,
                    playerId: true,
                    isVerified: true,
                  },
                },
              },
            },
          },
        });

        if (!current) {
          throw new Error("PAYOUT_BATCH_NOT_FOUND");
        }

        if (current.status !== "PREPARED") {
          throw new Error("PAYOUT_BATCH_NOT_PREPARED");
        }

        if (current.items.length === 0) {
          throw new Error("EMPTY_PAYOUT_ITEMS");
        }

        if (current.items.some((item) => item.status !== "PREPARED")) {
          throw new Error("PAYOUT_ITEM_NOT_PREPARED");
        }

        // Game-currency items require a confirmed, unchanged, verified profile.
        for (const item of current.items) {
          if (item.assetType !== "GAME_CURRENCY") {
            continue;
          }

          const profile = item.gameProfile;

          if (
            !item.gamePlayerIdConfirmedAt ||
            !item.gamePlayerIdSnapshot?.trim() ||
            !profile ||
            !profile.isVerified ||
            profile.userId !== item.userId ||
            profile.communityId !== item.communityId ||
            profile.playerId !== item.gamePlayerIdSnapshot
          ) {
            throw new Error("PLAYER_GAME_ID_CONFIRMATION_REQUIRED");
          }
        }

        const now = new Date();

        // Update all prepared items and require an exact affected-row count.
        const updatedItems = await tx.rewardPayoutItem.updateMany({
          where: {
            batchId: current.id,
            status: "PREPARED",
          },
          data: {
            status: "APPROVED",
            approvedById: platformOwnerUserId,
            approvedAt: now,
          },
        });

        if (updatedItems.count !== current.items.length) {
          throw new Error("PAYOUT_ITEM_APPROVAL_COUNT_MISMATCH");
        }

        // Update the batch conditionally and require exactly one affected row.
        const updatedBatch = await tx.rewardPayoutBatch.updateMany({
          where: {
            id: current.id,
            status: "PREPARED",
          },
          data: {
            status: "APPROVED",
            approvedById: platformOwnerUserId,
            approvedAt: now,
          },
        });

        if (updatedBatch.count !== 1) {
          throw new Error("PAYOUT_BATCH_APPROVAL_COUNT_MISMATCH");
        }

        const approved = await tx.rewardPayoutBatch.findUnique({
          where: { id: current.id },
          include: {
            items: {
              orderBy: { id: "asc" },
            },
          },
        });

        if (
          !approved ||
          approved.status !== "APPROVED" ||
          approved.items.length !== current.items.length ||
          approved.items.some(
            (item) =>
              item.status !== "APPROVED" ||
              item.approvedById !== platformOwnerUserId ||
              !item.approvedAt,
          )
        ) {
          throw new Error("PAYOUT_APPROVAL_VERIFICATION_FAILED");
        }

        await appendPayoutAuditLog(tx, {
          actorUserId: platformOwnerUserId,
          action: "PAYOUT_BATCH_APPROVED",
          targetType: "REWARD_PAYOUT_BATCH",
          targetId: current.id,
          outcome: "SUCCESS",
          metadata: {
            previousStatus: "PREPARED",
            nextStatus: "APPROVED",
            itemCount: current.items.length,
          },
        });

        return approved;
      },
      {
        isolationLevel: "Serializable",
      },
    );

    const responseBatch = {
      ...batch,
      items: batch.items.map((item) =>
        Object.fromEntries(
          Object.entries(item).filter(
            ([key]) => key !== "userId" && key !== "communityId",
          ),
        ),
      ),
    };

    return NextResponse.json(
      { batch: responseBatch },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    const code =
      error instanceof Error
        ? error.message
        : "PAYOUT_APPROVAL_FAILED";

    const status =
      code === "PAYOUT_BATCH_NOT_FOUND"
        ? 404
        : code === "PAYOUT_EXECUTOR_NOT_CURRENT_OWNER"
          ? 403
          : code === "PLATFORM_OWNER_NOT_CONFIGURED"
            ? 503
            : 409;

    return errorResponse(code, status);
  }
}