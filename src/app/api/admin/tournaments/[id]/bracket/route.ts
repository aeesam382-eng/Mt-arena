import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { generateTournamentBracket } from "@/lib/tournaments/bracket-generation-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: { id: string };
};

const MAX_BODY_BYTES = 4096;
const MAX_REASON_LENGTH = 500;

type ErrorDefinition = {
  status: number;
  ar: string;
  en: string;
};

const ERROR_DEFINITIONS: Record<string, ErrorDefinition> = {
  UNAUTHENTICATED: {
    status: 401,
    ar: "يجب تسجيل الدخول أولاً.",
    en: "Authentication is required.",
  },
  FORBIDDEN: {
    status: 403,
    ar: "لا تملك صلاحية إدارة براكت البطولة.",
    en: "You are not allowed to manage this tournament bracket.",
  },
  INVALID_CSRF_REQUEST: {
    status: 403,
    ar: "تعذر التحقق من مصدر الطلب.",
    en: "The request origin could not be verified.",
  },
  TOURNAMENT_NOT_FOUND: {
    status: 404,
    ar: "البطولة غير موجودة.",
    en: "The tournament was not found.",
  },
  INVALID_TOURNAMENT_ID: {
    status: 400,
    ar: "معرف البطولة غير صالح.",
    en: "The tournament identifier is invalid.",
  },
  REQUEST_TOO_LARGE: {
    status: 413,
    ar: "حجم الطلب أكبر من الحد المسموح.",
    en: "The request exceeds the allowed size.",
  },
  INVALID_JSON_BODY: {
    status: 400,
    ar: "صيغة JSON غير صالحة.",
    en: "The JSON body is invalid.",
  },
  INVALID_REQUEST_BODY: {
    status: 400,
    ar: "بيانات الطلب غير صالحة.",
    en: "The request body is invalid.",
  },
  UNEXPECTED_REQUEST_FIELD: {
    status: 400,
    ar: "يحتوي الطلب على حقل غير مسموح.",
    en: "The request contains an unsupported field.",
  },
  INVALID_REASON: {
    status: 400,
    ar: "سبب إعادة التوليد يجب أن يكون نصاً.",
    en: "The regeneration reason must be a string.",
  },
  BRACKET_REASON_TOO_LONG: {
    status: 400,
    ar: "سبب إعادة التوليد يتجاوز 500 حرف.",
    en: "The regeneration reason exceeds 500 characters.",
  },
  BRACKET_REGENERATION_REASON_REQUIRED: {
    status: 400,
    ar: "سبب إعادة التوليد مطلوب.",
    en: "A regeneration reason is required.",
  },
  BRACKET_PERMISSION_DENIED: {
    status: 403,
    ar: "لا تملك صلاحية إدارة براكت البطولة.",
    en: "You do not have bracket management permission.",
  },
  BRACKET_REGISTRATION_NOT_CLOSED: {
    status: 409,
    ar: "لا يمكن توليد البراكت قبل إغلاق التسجيل.",
    en: "The bracket cannot be generated before registration closes.",
  },
  BRACKET_TOURNAMENT_ALREADY_STARTED: {
    status: 409,
    ar: "لا يمكن توليد البراكت بعد بدء البطولة.",
    en: "The bracket cannot be generated after the tournament starts.",
  },
  BRACKET_MINIMUM_ENTRIES_NOT_MET: {
    status: 409,
    ar: "عدد المشاركات المؤهلة غير كافٍ لتوليد البراكت.",
    en: "There are not enough eligible entries to generate the bracket.",
  },
  BRACKET_REGENERATION_LOCKED: {
    status: 409,
    ar: "إعادة التوليد مقفلة بعد بدء إحدى المباريات.",
    en: "Regeneration is locked after a match has started.",
  },
  BRACKET_REGENERATION_CONFLICT: {
    status: 409,
    ar: "حدث تعارض أثناء إعادة التوليد. حاول تحديث البيانات.",
    en: "A regeneration conflict occurred. Refresh the data and try again.",
  },
  BRACKET_AUTHORIZATION_CHECK_FAILED: {
    status: 503,
    ar: "تعذر التحقق من صلاحيات الإدارة حالياً.",
    en: "Administrative authorization is temporarily unavailable.",
  },
};

function errorResponse(
  code: string,
  status?: number,
) {
  const definition = ERROR_DEFINITIONS[code];

  return NextResponse.json(
    {
      error: definition ? code : "BRACKET_GENERATION_FAILED",
      message: definition
        ? {
            ar: definition.ar,
            en: definition.en,
          }
        : {
            ar: "تعذر إتمام عملية توليد البراكت.",
            en: "The bracket operation could not be completed.",
          },
    },
    {
      status: status ?? definition?.status ?? 500,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function getPrismaCode(error: unknown): string | null {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }

  return null;
}

export async function POST(
  request: Request,
  { params }: RouteContext,
) {
  const actor = await getCurrentUser();

  if (!actor) {
    return errorResponse("UNAUTHENTICATED");
  }

  if (!isValidCsrfRequest(request)) {
    return errorResponse("INVALID_CSRF_REQUEST");
  }

  const tournamentId = params.id?.trim();

  if (!tournamentId) {
    return errorResponse("INVALID_TOURNAMENT_ID");
  }

  let rawBody: string;

  try {
    rawBody = await request.text();
  } catch {
    return errorResponse("INVALID_JSON_BODY");
  }

  if (
    new TextEncoder().encode(rawBody).byteLength >
    MAX_BODY_BYTES
  ) {
    return errorResponse("REQUEST_TOO_LARGE");
  }

  let body: unknown;

  try {
    body = JSON.parse(rawBody);
  } catch {
    return errorResponse("INVALID_JSON_BODY");
  }

  if (!isRecord(body)) {
    return errorResponse("INVALID_REQUEST_BODY");
  }

  if (
    Object.keys(body).some(
      (key) => key !== "reason",
    )
  ) {
    return errorResponse("UNEXPECTED_REQUEST_FIELD");
  }

  if (
    body.reason !== undefined &&
    typeof body.reason !== "string"
  ) {
    return errorResponse("INVALID_REASON");
  }

  const reason =
    typeof body.reason === "string"
      ? body.reason.trim()
      : undefined;

  if (
    reason !== undefined &&
    reason.length > MAX_REASON_LENGTH
  ) {
    return errorResponse("BRACKET_REASON_TOO_LONG");
  }

  try {
    const result = await generateTournamentBracket({
      tournamentId,
      actorUserId: actor.id,
      reason,
    });

    return NextResponse.json(
      {
        status: result.version === 1
          ? "GENERATED"
          : "REGENERATED",
        version: result.version,
        entryCount: result.entryCount,
        roundCount: result.roundCount,
        matchCount: result.matchCount,
        byeCount: result.byeCount,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    const code =
      error instanceof Error
        ? error.message
        : "BRACKET_GENERATION_FAILED";

    if (code === "BRACKET_REGENERATION_CONFLICT") {
      return errorResponse(code);
    }

    if (getPrismaCode(error) === "P2034") {
      return errorResponse("BRACKET_REGENERATION_CONFLICT");
    }

    return errorResponse(code);
  }
}
