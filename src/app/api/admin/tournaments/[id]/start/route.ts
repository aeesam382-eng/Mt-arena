import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { adminApiAuthorization } from "@/lib/admin-authorization";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { prisma } from "@/lib/prisma";
import { startTournamentLifecycleInTransaction } from "@/lib/tournaments/tournament-lifecycle-service";

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, { ar: string; en: string; status: number }> = {
  INVALID_TOURNAMENT_LIFECYCLE_SCOPE: {
    ar: "بيانات بدء البطولة غير صالحة.",
    en: "The tournament start request is invalid.",
    status: 400,
  },
  INVALID_TOURNAMENT_LIFECYCLE_TIME: {
    ar: "تعذر التحقق من وقت بدء البطولة.",
    en: "The tournament start time could not be validated.",
    status: 400,
  },
  TOURNAMENT_NOT_FOUND: {
    ar: "البطولة غير موجودة.",
    en: "Tournament not found.",
    status: 404,
  },
  TOURNAMENT_START_NOT_DUE: {
    ar: "لم يحِن موعد بدء البطولة بعد.",
    en: "The tournament is not due to start yet.",
    status: 409,
  },
  TOURNAMENT_REGISTERED_ENTRIES_INSUFFICIENT: {
    ar: "لا يوجد عدد كافٍ من المشاركين المسجلين لبدء البطولة.",
    en: "There are not enough registered entries to start the tournament.",
    status: 409,
  },
  TOURNAMENT_ACTIVE_BRACKET_REQUIRED: {
    ar: "يلزم وجود جدول بطولة نشط واحد لبدء البطولة.",
    en: "Exactly one active tournament bracket is required.",
    status: 409,
  },
  TOURNAMENT_BRACKET_ENTRIES_MISMATCH: {
    ar: "بيانات جدول البطولة لا تطابق المشاركين المسجلين.",
    en: "The tournament bracket does not match the registered entries.",
    status: 409,
  },
  TOURNAMENT_BRACKET_MATCHES_NOT_READY: {
    ar: "مباريات جدول البطولة غير جاهزة للبدء.",
    en: "The tournament bracket matches are not ready to start.",
    status: 409,
  },
  TOURNAMENT_LIFECYCLE_CONFLICT: {
    ar: "لا يمكن بدء البطولة من حالتها الحالية.",
    en: "The tournament cannot start from its current state.",
    status: 409,
  },
  REWARD_POLICY_ALREADY_FROZEN: {
    ar: "تم تثبيت مكافآت هذه البطولة مسبقاً.",
    en: "Rewards for this tournament have already been frozen.",
    status: 409,
  },
  REWARD_POLICY_NOT_CONFIGURED: {
    ar: "لم يتم إعداد سياسة مكافآت صالحة لهذا المجتمع.",
    en: "No reward policy is configured for this community.",
    status: 409,
  },
  REWARD_POLICY_INVALID: {
    ar: "إعدادات مكافآت البطولة غير صالحة.",
    en: "The tournament reward policy is invalid.",
    status: 409,
  },
};

function errorResponse(code: string) {
  const known = ERROR_MESSAGES[code];
  const message = known ?? {
    ar: "تعذر بدء البطولة حالياً. يرجى المحاولة لاحقاً.",
    en: "The tournament could not be started. Please try again later.",
    status: 500,
  };
  return NextResponse.json(
    { error: message },
    { status: message.status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const denied = await adminApiAuthorization("tournaments.rewards.manage");
  if (denied) return denied;

  if (!isValidCsrfRequest(request)) {
    return NextResponse.json(
      {
        error: {
          ar: "تعذر التحقق من مصدر الطلب.",
          en: "The request origin could not be verified.",
        },
      },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const tournamentId = typeof params.id === "string" ? params.id.trim() : "";
  if (!tournamentId) {
    return errorResponse("INVALID_TOURNAMENT_LIFECYCLE_SCOPE");
  }

  const actor = await getCurrentUser();
  if (!actor) {
    return NextResponse.json(
      { error: { ar: "يلزم تسجيل الدخول.", en: "Authentication is required." } },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const snapshot = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Tournament" WHERE "id" = ${tournamentId} FOR UPDATE`;

      await startTournamentLifecycleInTransaction(tx, {
        tournamentId,
        actorUserId: actor.id,
        now: new Date(),
      });

      const tournament = await tx.tournament.findUnique({
        where: { id: tournamentId },
        select: { id: true, communityId: true },
      });
      if (!tournament) throw new Error("TOURNAMENT_NOT_FOUND");

      const existing = await tx.tournamentRewardSnapshot.findUnique({
        where: { tournamentId: tournament.id },
      });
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

      return tx.tournamentRewardSnapshot.create({
        data: {
          tournamentId: tournament.id,
          policyVersion: policy.version,
          policySnapshot: JSON.parse(JSON.stringify(raw)) as Prisma.InputJsonObject,
          mvpFormula: JSON.parse(JSON.stringify(mvpFormula)) as Prisma.InputJsonObject,
          announcedRewards: JSON.parse(JSON.stringify(announcedRewards)) as Prisma.InputJsonObject,
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ snapshot }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = error instanceof Error ? error.message : "TOURNAMENT_START_FAILED";
    return errorResponse(code);
  }
}
