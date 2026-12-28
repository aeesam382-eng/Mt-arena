import { NextResponse } from "next/server";
import { adminApiAuthorization } from "@/lib/admin-authorization";
import { getCurrentUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(_: Request, { params }: { params: { batchId: string } }) {
  const denied = await adminApiAuthorization("rewards.payout.approve");
  if (denied) return denied;
  const actor = await getCurrentUser();
  if (!actor) return NextResponse.json({ error: "UNAUTHENTICATED" }, { status: 401 });
  const owner = await prisma.teamMember.findUnique({ where: { userId: actor.id }, select: { isActive: true, roles: { select: { role: { select: { key: true } } } } } });
  if (!owner?.isActive || !owner.roles.some(({ role }) => role.key === "OWNER")) return NextResponse.json({ error: "OWNER_APPROVAL_REQUIRED" }, { status: 403 });

  try {
    const batch = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw\`SELECT "id" FROM "reward_payout_batches" WHERE "id" = \${params.batchId} FOR UPDATE\`;
      const current = await tx.rewardPayoutBatch.findUnique({
        where: { id: params.batchId },
        include: { items: true },
      });
      if (!current) throw new Error("PAYOUT_BATCH_NOT_FOUND");
      if (current.status !== "PREPARED" || current.items.length === 0) throw new Error("PAYOUT_BATCH_NOT_PREPARED");
      if (current.items.some((item) => item.status !== "PREPARED")) throw new Error("PAYOUT_ITEM_NOT_PREPARED");
      if (current.items.some((item) => item.assetType === "GAME_CURRENCY" && !item.gamePlayerIdConfirmedAt)) {
        throw new Error("PLAYER_GAME_ID_CONFIRMATION_REQUIRED");
      }
      const now = new Date();
      await tx.rewardPayoutItem.updateMany({
        where: { batchId: current.id, status: "PREPARED" },
        data: { status: "APPROVED", approvedById: actor.id, approvedAt: now },
      });
      return tx.rewardPayoutBatch.update({
        where: { id: current.id },
        data: { status: "APPROVED", approvedById: actor.id, approvedAt: now },
        include: { items: true },
      });
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ batch }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "PAYOUT_APPROVAL_FAILED";
    return NextResponse.json({ error: code }, { status: code === "PAYOUT_BATCH_NOT_FOUND" ? 404 : 409 });
  }
}
