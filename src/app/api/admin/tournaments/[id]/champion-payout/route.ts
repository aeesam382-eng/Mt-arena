import { NextResponse } from "next/server";
import { adminApiAuthorization } from "@/lib/admin-authorization";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { createChampionPayout } from "@/lib/tournaments/champion-payout-service";

export const dynamic = "force-dynamic";

const ERROR_MESSAGES: Record<string, { ar: string; en: string; status: number }> = {
  CHAMPION_PAYOUT_TOURNAMENT_NOT_FOUND: {
    ar: "البطولة غير موجودة.",
    en: "Tournament not found.",
    status: 404,
  },
  CHAMPION_PAYOUT_CHAMPION_NOT_FOUND: {
    ar: "لم يتم تحديد بطل لهذه البطولة.",
    en: "No champion has been recorded for this tournament.",
    status: 404,
  },
  CHAMPION_PAYOUT_SNAPSHOT_NOT_FOUND: {
    ar: "لقطة مكافآت البطولة غير موجودة.",
    en: "The tournament reward snapshot was not found.",
    status: 404,
  },
  CHAMPION_PAYOUT_POLICY_INVALID: {
    ar: "سياسة مكافأة البطل غير صالحة.",
    en: "The champion reward policy is invalid.",
    status: 409,
  },
  CHAMPION_PAYOUT_CAPTAIN_NOT_FOUND: {
    ar: "تعذر تحديد قائد البطل المؤهل.",
    en: "The eligible champion captain could not be identified.",
    status: 409,
  },
  CHAMPION_PAYOUT_CONFLICT: {
    ar: "توجد دفعة مكافأة متعارضة لهذه البطولة.",
    en: "A conflicting reward payout exists for this tournament.",
    status: 409,
  },
};

function jsonResponse(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function errorResponse(code: string) {
  const known = ERROR_MESSAGES[code];
  const message = known ?? {
    ar: "تعذر إعداد مكافأة البطل حالياً.",
    en: "The champion payout could not be prepared.",
    status: 500,
  };
  return jsonResponse({ error: message }, message.status);
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } },
) {
  const denied = await adminApiAuthorization("tournaments.rewards.manage");
  if (denied) {
    denied.headers.set("Cache-Control", "no-store");
    return denied;
  }

  if (!isValidCsrfRequest(request)) {
    return jsonResponse(
      {
        error: {
          ar: "تعذر التحقق من مصدر الطلب.",
          en: "The request origin could not be verified.",
        },
      },
      403,
    );
  }

  const tournamentId = typeof params.id === "string" ? params.id.trim() : "";
  if (!tournamentId) {
    return errorResponse("CHAMPION_PAYOUT_TOURNAMENT_NOT_FOUND");
  }

  const actor = await getCurrentUser();
  if (!actor) {
    return jsonResponse(
      {
        error: {
          ar: "يلزم تسجيل الدخول.",
          en: "Authentication is required.",
        },
      },
      401,
    );
  }

  try {
    const { batch, item } = await createChampionPayout({
      tournamentId,
      actorUserId: actor.id,
    });

    return jsonResponse({
      batch: {
        id: batch.id,
        status: batch.status,
      },
      item: {
        id: item.id,
        status: item.status,
        assetType: item.assetType,
        amount: item.amount.toString(),
      },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "CHAMPION_PAYOUT_FAILED";
    return errorResponse(code);
  }
}
