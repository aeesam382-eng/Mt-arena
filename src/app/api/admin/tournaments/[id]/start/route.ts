import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { adminApiAuthorization } from "@/lib/admin-authorization";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function POST(_: Request, { params }: { params: { id: string } }) {
  const denied = await adminApiAuthorization("tournaments.rewards.manage");
  if (denied) return denied;

  try {
    const snapshot = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${params.id} FOR UPDATE`;
      const tournament = await tx.tournament.findUnique({ where: { id: params.id } });
      if (!tournament) throw new Error("TOURNAMENT_NOT_FOUND");
      if (tournament.status !== "PUBLISHED" && tournament.status !== "REGISTRATION_OPEN" && tournament.status !== "REGISTRATION_CLOSED") {
        throw new Error("TOURNAMENT_CANNOT_START");
      }
      const existing = await tx.tournamentRewardSnapshot.findUnique({ where: { tournamentId: tournament.id } });
      if (existing) throw new Error("REWARD_POLICY_ALREADY_FROZEN");
      const policy = await tx.rewardPolicy.findFirst({
        where: { communityId: tournament.communityId },
        orderBy: { createdAt: "desc" },
      });
      if (!policy) throw new Error("REWARD_POLICY_NOT_CONFIGURED");
      const raw = policy.policy as Record<string, unknown>;
      const mvpFormula = raw.mvpFormula;
      const announcedRewards = raw.announcedRewards ?? raw.rewards;
      if (!mvpFormula || !announcedRewards) throw new Error("REWARD_POLICY_INVALID");
      const frozen = await tx.tournamentRewardSnapshot.create({
        data: {
          tournamentId: tournament.id,
          policyVersion: policy.version,
          policySnapshot: JSON.parse(JSON.stringify(raw)) as Prisma.InputJsonObject,
          mvpFormula: JSON.parse(JSON.stringify(mvpFormula)) as Prisma.InputJsonObject,
          announcedRewards: JSON.parse(JSON.stringify(announcedRewards)) as Prisma.InputJsonObject,
        },
      });
      await tx.tournament.update({ where: { id: tournament.id }, data: { status: "IN_PROGRESS" } });
      return frozen;
    }, { isolationLevel: "Serializable" });
    return NextResponse.json({ snapshot }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "TOURNAMENT_START_FAILED";
    const status = code === "TOURNAMENT_NOT_FOUND" ? 404 : code === "REWARD_POLICY_NOT_CONFIGURED" || code === "REWARD_POLICY_INVALID" ? 409 : 409;
    return NextResponse.json({ error: code }, { status });
  }
}
