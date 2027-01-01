import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import {
  cancelTournament,
  closeTournamentRegistration,
  completeTournament,
  openTournamentRegistration,
  publishTournament,
} from "@/lib/tournaments/tournament-lifecycle-service";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };
type LifecycleAction =
  | "publish"
  | "open-registration"
  | "close-registration"
  | "complete"
  | "cancel";

type ErrorDefinition = { status: number; ar: string; en: string };

const ERROR_DEFINITIONS: Record<string, ErrorDefinition> = {
  UNAUTHENTICATED: { status: 401, ar: "يجب تسجيل الدخول أولاً.", en: "Authentication is required." },
  INVALID_CSRF_REQUEST: { status: 403, ar: "تعذر التحقق من مصدر الطلب.", en: "The request origin could not be verified." },
  INVALID_TOURNAMENT_ID: { status: 400, ar: "معرف البطولة غير صالح.", en: "The tournament identifier is invalid." },
  INVALID_JSON_BODY: { status: 400, ar: "صيغة JSON غير صالحة.", en: "The JSON body is invalid." },
  INVALID_REQUEST_BODY: { status: 400, ar: "بيانات الطلب غير صالحة.", en: "The request body is invalid." },
  UNEXPECTED_REQUEST_FIELD: { status: 400, ar: "يحتوي الطلب على حقل غير مسموح.", en: "The request contains an unsupported field." },
  INVALID_TOURNAMENT_LIFECYCLE_SCOPE: { status: 400, ar: "بيانات عملية دورة حياة البطولة غير صالحة.", en: "The tournament lifecycle scope is invalid." },
  INVALID_TOURNAMENT_LIFECYCLE_TIME: { status: 400, ar: "وقت عملية دورة حياة البطولة غير صالح.", en: "The tournament lifecycle time is invalid." },
  TOURNAMENT_ADMIN_PERMISSION_REQUIRED: { status: 403, ar: "لا تملك صلاحية إدارة دورة حياة البطولة.", en: "You do not have permission to manage the tournament lifecycle." },
  TOURNAMENT_LIFECYCLE_AUTHORIZATION_CHECK_FAILED: { status: 503, ar: "تعذر التحقق من صلاحيات الإدارة حالياً.", en: "Administrative authorization is temporarily unavailable." },
  TOURNAMENT_NOT_FOUND: { status: 404, ar: "البطولة غير موجودة.", en: "The tournament was not found." },
  TOURNAMENT_COMMUNITY_NOT_ACTIVE: { status: 409, ar: "لا يمكن نشر البطولة لأن المجتمع أو اللعبة غير مفعّلين.", en: "The tournament cannot be published because its community or game is not active." },
  TOURNAMENT_DATE_ORDER_INVALID: { status: 409, ar: "ترتيب مواعيد البطولة غير صالح.", en: "The tournament dates are not in a valid order." },
  TOURNAMENT_PUBLICATION_DATES_MUST_BE_FUTURE: { status: 409, ar: "يجب أن تكون مواعيد إغلاق التسجيل وبدء البطولة في المستقبل.", en: "The registration closing and tournament start dates must be in the future." },
  TOURNAMENT_NOT_PUBLISHED: { status: 409, ar: "يجب نشر البطولة أولاً.", en: "The tournament must be published first." },
  TOURNAMENT_REGISTRATION_NOT_OPENABLE: { status: 409, ar: "لا يمكن فتح التسجيل في الحالة أو الوقت الحاليين.", en: "Registration cannot be opened in the current state or at this time." },
  TOURNAMENT_REGISTRATION_NOT_CLOSABLE: { status: 409, ar: "لا يمكن إغلاق التسجيل في الحالة الحالية.", en: "Registration cannot be closed in the current state." },
  TOURNAMENT_REGISTRATION_NOT_DUE_OR_FULL: { status: 409, ar: "لم يحِن موعد إغلاق التسجيل ولم تكتمل السعة بعد.", en: "Registration is not due to close and capacity has not been reached." },
  TOURNAMENT_START_NOT_DUE: { status: 409, ar: "لم يحِن موعد بدء البطولة بعد.", en: "The tournament is not scheduled to start yet." },
  TOURNAMENT_REGISTERED_ENTRIES_INSUFFICIENT: { status: 409, ar: "عدد المشاركات المسجلة غير كافٍ لبدء البطولة.", en: "There are not enough registered entries to start the tournament." },
  TOURNAMENT_ACTIVE_BRACKET_REQUIRED: { status: 409, ar: "يلزم وجود براكت نشط واحد للبطولة.", en: "Exactly one active tournament bracket is required." },
  TOURNAMENT_BRACKET_ENTRIES_MISMATCH: { status: 409, ar: "بيانات المشاركين في البراكت لا تطابق التسجيلات أو نمط البطولة.", en: "The bracket entries do not match the registrations or tournament format." },
  TOURNAMENT_BRACKET_MATCHES_NOT_READY: { status: 409, ar: "مباريات البراكت غير جاهزة لبدء البطولة.", en: "The bracket matches are not ready for the tournament to start." },
  TOURNAMENT_CHAMPION_REQUIRED: { status: 409, ar: "يجب تحديد بطل البطولة قبل إكمالها.", en: "A tournament champion is required before completion." },
  TOURNAMENT_CHAMPION_ALREADY_EXISTS: { status: 409, ar: "لا يمكن إلغاء البطولة بعد تسجيل بطل لها.", en: "The tournament cannot be cancelled after a champion has been recorded." },
  TOURNAMENT_LIFECYCLE_CONFLICT: { status: 409, ar: "تغيرت حالة البطولة أو لم تعد تسمح بهذه العملية.", en: "The tournament state changed or no longer allows this operation." },
  TOURNAMENT_LIFECYCLE_OPERATION_FAILED: { status: 500, ar: "تعذر إتمام عملية دورة حياة البطولة.", en: "The tournament lifecycle operation could not be completed." },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorResponse(code: string) {
  const definition = ERROR_DEFINITIONS[code];
  return NextResponse.json(
    {
      error: definition ? code : "TOURNAMENT_LIFECYCLE_OPERATION_FAILED",
      message: definition
        ? { ar: definition.ar, en: definition.en }
        : {
            ar: "تعذر إتمام عملية دورة حياة البطولة.",
            en: "The tournament lifecycle operation could not be completed.",
          },
    },
    {
      status: definition?.status ?? 500,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  const actor = await getCurrentUser();
  if (!actor) return errorResponse("UNAUTHENTICATED");
  if (!isValidCsrfRequest(request)) return errorResponse("INVALID_CSRF_REQUEST");

  const tournamentId = params.id?.trim();
  if (!tournamentId) return errorResponse("INVALID_TOURNAMENT_ID");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON_BODY");
  }

  if (!isRecord(body)) return errorResponse("INVALID_REQUEST_BODY");
  if (Object.keys(body).some((key) => key !== "action")) {
    return errorResponse("UNEXPECTED_REQUEST_FIELD");
  }

  const action = body.action;
  if (
    action !== "publish" &&
    action !== "open-registration" &&
    action !== "close-registration" &&
    action !== "complete" &&
    action !== "cancel"
  ) {
    return errorResponse("INVALID_REQUEST_BODY");
  }

  try {
    const scope = { tournamentId, actorUserId: actor.id };
    let result: { status: string };

    switch (action as LifecycleAction) {
      case "publish":
        result = await publishTournament(scope);
        break;
      case "open-registration":
        result = await openTournamentRegistration(scope);
        break;
      case "close-registration":
        result = await closeTournamentRegistration(scope);
        break;
      case "complete":
        result = await completeTournament(scope);
        break;
      case "cancel":
        result = await cancelTournament(scope);
        break;
    }

    return NextResponse.json(
      { status: result.status },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const code = error instanceof Error ? error.message : "TOURNAMENT_LIFECYCLE_OPERATION_FAILED";
    return errorResponse(code);
  }
}
