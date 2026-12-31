import { NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/auth-security";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import {
  approveTournamentMatchResult,
  correctTournamentMatchResult,
  rejectTournamentMatchResult,
  startTournamentMatch,
  submitTournamentMatchResult,
} from "@/lib/tournaments/match-results-service";

export const dynamic = "force-dynamic";
const MAX_BODY_BYTES = 16 * 1024;
const MAX_ID_LENGTH = 128;
const MAX_REASON_LENGTH = 500;
const MAX_EVIDENCE_LENGTH = 4000;

type Language = "ar" | "en";
type Action = "START_MATCH" | "SUBMIT_RESULT" | "APPROVE_RESULT" | "REJECT_RESULT" | "CORRECT_RESULT";
type ErrorDefinition = { ar: string; en: string };

const ERROR_DEFINITIONS: Record<string, ErrorDefinition> = {
  INVALID_CSRF_REQUEST: { ar: "تعذر التحقق من مصدر الطلب. حدّث الصفحة ثم حاول مجدداً.", en: "The request origin could not be verified. Refresh the page and try again." },
  INVALID_JSON_BODY: { ar: "صيغة JSON غير صالحة.", en: "The JSON body is invalid." },
  INVALID_REQUEST_BODY: { ar: "محتوى الطلب غير صالح.", en: "The request body is invalid." },
  REQUEST_TOO_LARGE: { ar: "حجم الطلب أكبر من الحد المسموح.", en: "The request body exceeds the allowed size." },
  UNEXPECTED_REQUEST_FIELD: { ar: "يحتوي الطلب على حقل غير مسموح.", en: "The request contains an unexpected field." },
  INVALID_ACTION: { ar: "العملية المطلوبة غير صالحة.", en: "The requested action is invalid." },
  INVALID_FIELD_TYPE: { ar: "نوع أحد الحقول غير صالح.", en: "A field has an invalid type." },
  REQUIRED_FIELD_INVALID: { ar: "أحد الحقول المطلوبة فارغ أو يتجاوز الطول المسموح.", en: "A required field is empty or exceeds its allowed length." },
  OPTIONAL_FIELD_INVALID: { ar: "أحد الحقول الاختيارية غير صالح أو يتجاوز الطول المسموح.", en: "An optional field is invalid or exceeds its allowed length." },
  INVALID_TOURNAMENT_RESULT_RESOLUTION_TYPE: { ar: "نوع حسم المباراة غير صالح.", en: "The match resolution type is invalid." },
  INVALID_TOURNAMENT_RESULT_WINNER: { ar: "الفائز المحدد غير صالح.", en: "The selected winner is invalid." },
  INVALID_TOURNAMENT_RESULT_POINTS: { ar: "النقاط يجب أن تكون أعداداً صحيحة غير سالبة.", en: "Points must be non-negative safe integers." },
  TOURNAMENT_RESULT_POINTS_MUST_BE_PAIRED: { ar: "يجب إدخال نقاط الطرفين معاً أو تركهما معاً.", en: "Both entries' points must be supplied together or omitted together." },
  TOURNAMENT_RESULT_REASON_TOO_LONG: { ar: "سبب الحسم يتجاوز 500 حرف.", en: "The resolution reason exceeds 500 characters." },
  TOURNAMENT_RESULT_RESOLUTION_REASON_REQUIRED: { ar: "سبب الحسم مطلوب لهذا النوع من النتائج.", en: "A resolution reason is required for this result type." },
  TOURNAMENT_RESULT_EVIDENCE_TOO_LONG: { ar: "مرجع الإثبات يتجاوز 4000 حرف.", en: "The evidence reference exceeds 4000 characters." },
  TOURNAMENT_RESULT_REJECTION_REASON_REQUIRED: { ar: "سبب رفض النتيجة مطلوب.", en: "A rejection reason is required." },
  TOURNAMENT_RESULT_CORRECTION_REASON_REQUIRED: { ar: "سبب تصحيح النتيجة مطلوب.", en: "A correction reason is required." },
  INVALID_TOURNAMENT_RESULTS_SCOPE: { ar: "نطاق المباراة أو النتيجة غير صالح.", en: "The match or result scope is invalid." },
  TOURNAMENT_RESULTS_PERMISSION_DENIED: { ar: "ليست لديك صلاحية إدارة نتائج البطولات.", en: "You do not have permission to manage tournament results." },
  TOURNAMENT_RESULTS_AUTHORIZATION_CHECK_FAILED: { ar: "تعذر التحقق من صلاحيات إدارة النتائج حالياً.", en: "Tournament-results authorization is temporarily unavailable." },
  TOURNAMENT_MATCH_NOT_FOUND: { ar: "المباراة غير موجودة.", en: "The match was not found." },
  TOURNAMENT_MATCH_RESULT_NOT_FOUND: { ar: "نتيجة المباراة غير موجودة.", en: "The match result was not found." },
  TOURNAMENT_NOT_FOUND: { ar: "البطولة غير موجودة.", en: "The tournament was not found." },
  TOURNAMENT_RESULT_WINNER_NOT_IN_MATCH: { ar: "الفائز المحدد ليس أحد طرفي المباراة.", en: "The selected winner is not an entry in this match." },
  TOURNAMENT_RESULT_WINNER_MUST_HAVE_HIGHER_SCORE: { ar: "يجب أن تكون نقاط الفائز أعلى من نقاط الطرف الآخر.", en: "The winner must have a higher score than the other entry." },
  TOURNAMENT_BRACKET_NEXT_SLOT_INVALID: { ar: "موضع التأهل في الجدول غير صالح.", en: "The bracket advancement slot is invalid." },
  TOURNAMENT_BRACKET_NEXT_MATCH_INVALID: { ar: "المباراة التالية في الجدول غير صالحة.", en: "The next bracket match is invalid." },
  TOURNAMENT_NEXT_MATCH_ALREADY_STARTED: { ar: "بدأت المباراة التالية ولا يمكن تغيير طرفيها.", en: "The next match has started and its entries can no longer be changed." },
  TOURNAMENT_BRACKET_NEXT_SLOT_CONFLICT: { ar: "تعارض موضع التأهل في جدول البطولة.", en: "The bracket advancement slot conflicts with the current state." },
  TOURNAMENT_MATCH_BYE_CANNOT_START: { ar: "لا يمكن بدء مباراة الإعفاء.", en: "A BYE match cannot be started." },
  TOURNAMENT_MATCH_BYE_CANNOT_ACCEPT_RESULT: { ar: "لا تقبل مباراة الإعفاء إرسال نتيجة.", en: "A BYE match cannot accept a submitted result." },
  TOURNAMENT_MATCH_NOT_READY: { ar: "المباراة غير جاهزة؛ يجب تحديد طرفيها أولاً.", en: "The match is not ready; both entries must be assigned first." },
  TOURNAMENT_MATCH_ALREADY_COMPLETED: { ar: "المباراة مكتملة بالفعل.", en: "The match is already completed." },
  TOURNAMENT_MATCH_ALREADY_STARTED: { ar: "المباراة بدأت بالفعل أو لم تعد مجدولة.", en: "The match has already started or is no longer scheduled." },
  TOURNAMENT_MATCH_START_CONFLICT: { ar: "تغيرت حالة المباراة. حدّث الصفحة وحاول مجدداً.", en: "The match state changed. Refresh and try again." },
  TOURNAMENT_MATCH_NOT_IN_PROGRESS: { ar: "المباراة ليست قيد التنفيذ.", en: "The match is not in progress." },
  TOURNAMENT_MATCH_RESULT_ALREADY_PENDING: { ar: "توجد نتيجة مقترحة تنتظر القرار لهذه المباراة.", en: "A proposed result is already awaiting a decision for this match." },
  TOURNAMENT_MATCH_RESULT_NOT_PROPOSED: { ar: "النتيجة لم تعد بانتظار الموافقة أو الرفض.", en: "The result is no longer awaiting approval or rejection." },
  TOURNAMENT_MATCH_RESULT_DECISION_CONFLICT: { ar: "تم اتخاذ قرار بشأن النتيجة بالتزامن. حدّث الصفحة.", en: "A decision was made concurrently. Refresh the page." },
  TOURNAMENT_MATCH_COMPLETION_CONFLICT: { ar: "تغيرت حالة المباراة أثناء اعتماد النتيجة.", en: "The match state changed while approving the result." },
  TOURNAMENT_MATCH_RESULT_NOT_CORRECTABLE: { ar: "هذه النتيجة غير قابلة للتصحيح.", en: "This result cannot be corrected." },
  TOURNAMENT_MATCH_RESULT_MATCH_STATE_INVALID: { ar: "حالة المباراة لا تسمح بتصحيح النتيجة.", en: "The match state does not allow this result to be corrected." },
  TOURNAMENT_RESULT_CORRECTION_LOCKED_NEXT_MATCH_STARTED: { ar: "لا يمكن التصحيح بعد بدء المباراة التالية.", en: "The result cannot be corrected after the next match has started." },
  TOURNAMENT_RESULT_CORRECTION_LOCKED_CHAMPION_RESERVATION: { ar: "لا يمكن التصحيح بعد إنشاء حجز مرتبط ببطل البطولة.", en: "The result cannot be corrected after a champion reservation has been created." },
  TOURNAMENT_RESULT_CORRECTION_LOCKED_REWARD_PAYOUT: { ar: "لا يمكن التصحيح بعد إنشاء صرف مكافأة للبطولة.", en: "The result cannot be corrected after a tournament reward payout has been created." },
  TOURNAMENT_CHAMPION_RECORD_INVALID: { ar: "سجل بطل البطولة غير متوافق مع النتيجة الحالية.", en: "The tournament champion record does not match the current result." },
  TOURNAMENT_MATCH_RESULT_CORRECTION_CONFLICT: { ar: "تعارضت عملية تصحيح النتيجة مع تحديث آخر.", en: "The result correction conflicted with another update." },
  RATE_LIMIT_EXCEEDED: { ar: "تجاوزت الحد المسموح من الطلبات. حاول بعد دقيقة.", en: "Too many requests. Please try again in one minute." },
  SERVICE_UNAVAILABLE: { ar: "الخدمة غير متاحة مؤقتاً. حاول لاحقاً.", en: "The service is temporarily unavailable. Please try again later." },
  UNAUTHENTICATED: { ar: "يلزم تسجيل الدخول للمتابعة.", en: "You must be signed in to continue." },
  REQUEST_FAILED: { ar: "تعذر إكمال الطلب حالياً.", en: "The request could not be completed." },
};

const NOT_FOUND_ERRORS = new Set(["TOURNAMENT_MATCH_NOT_FOUND", "TOURNAMENT_MATCH_RESULT_NOT_FOUND", "TOURNAMENT_NOT_FOUND"]);
const BAD_REQUEST_ERRORS = new Set([
  "INVALID_TOURNAMENT_RESULTS_SCOPE", "INVALID_TOURNAMENT_RESULT_RESOLUTION_TYPE",
  "INVALID_TOURNAMENT_RESULT_WINNER", "INVALID_TOURNAMENT_RESULT_POINTS",
  "TOURNAMENT_RESULT_POINTS_MUST_BE_PAIRED", "TOURNAMENT_RESULT_REASON_TOO_LONG",
  "TOURNAMENT_RESULT_RESOLUTION_REASON_REQUIRED", "TOURNAMENT_RESULT_EVIDENCE_TOO_LONG",
  "TOURNAMENT_RESULT_REJECTION_REASON_REQUIRED", "TOURNAMENT_RESULT_CORRECTION_REASON_REQUIRED",
]);
const CONFLICT_ERRORS = new Set([
  "TOURNAMENT_RESULT_WINNER_NOT_IN_MATCH", "TOURNAMENT_RESULT_WINNER_MUST_HAVE_HIGHER_SCORE",
  "TOURNAMENT_BRACKET_NEXT_SLOT_INVALID", "TOURNAMENT_BRACKET_NEXT_MATCH_INVALID",
  "TOURNAMENT_NEXT_MATCH_ALREADY_STARTED", "TOURNAMENT_BRACKET_NEXT_SLOT_CONFLICT",
  "TOURNAMENT_MATCH_BYE_CANNOT_START", "TOURNAMENT_MATCH_BYE_CANNOT_ACCEPT_RESULT",
  "TOURNAMENT_MATCH_NOT_READY", "TOURNAMENT_MATCH_ALREADY_COMPLETED", "TOURNAMENT_MATCH_ALREADY_STARTED",
  "TOURNAMENT_MATCH_START_CONFLICT", "TOURNAMENT_MATCH_NOT_IN_PROGRESS",
  "TOURNAMENT_MATCH_RESULT_ALREADY_PENDING", "TOURNAMENT_MATCH_RESULT_NOT_PROPOSED",
  "TOURNAMENT_MATCH_RESULT_DECISION_CONFLICT", "TOURNAMENT_MATCH_COMPLETION_CONFLICT",
  "TOURNAMENT_MATCH_RESULT_NOT_CORRECTABLE", "TOURNAMENT_MATCH_RESULT_MATCH_STATE_INVALID",
  "TOURNAMENT_RESULT_CORRECTION_LOCKED_NEXT_MATCH_STARTED",
  "TOURNAMENT_RESULT_CORRECTION_LOCKED_CHAMPION_RESERVATION",
  "TOURNAMENT_RESULT_CORRECTION_LOCKED_REWARD_PAYOUT", "TOURNAMENT_CHAMPION_RECORD_INVALID",
  "TOURNAMENT_MATCH_RESULT_CORRECTION_CONFLICT",
]);

function isText(value: unknown): value is string {
  return typeof value === "string";
}

function requiredText(value: unknown, maxLength: number): string {
  if (!isText(value)) throw new Error("INVALID_FIELD_TYPE");
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) throw new Error("REQUIRED_FIELD_INVALID");
  return normalized;
}

function optionalText(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return value;
  if (!isText(value)) throw new Error("INVALID_FIELD_TYPE");
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new Error("OPTIONAL_FIELD_INVALID");
  return normalized || null;
}

function optionalPoints(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return value;
  if (typeof value !== "number") throw new Error("INVALID_FIELD_TYPE");
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("INVALID_TOURNAMENT_RESULT_POINTS");
  return value;
}

function rejectUnknownFields(body: Record<string, unknown>, allowed: readonly string[]): void {
  const permitted = new Set(["action", ...allowed]);
  if (Object.keys(body).some((key) => !permitted.has(key))) throw new Error("UNEXPECTED_REQUEST_FIELD");
}

function parseAction(value: unknown): Action {
  if (value === "START_MATCH" || value === "SUBMIT_RESULT" || value === "APPROVE_RESULT" || value === "REJECT_RESULT" || value === "CORRECT_RESULT") return value;
  throw new Error("INVALID_ACTION");
}

function errorResponse(code: string, status: number, language: Language) {
  const definition = ERROR_DEFINITIONS[code] ?? ERROR_DEFINITIONS.REQUEST_FAILED;
  return NextResponse.json({ error: code, message: definition[language] }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function getPrismaCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
}

function serviceErrorStatus(code: string): number {
  if (code === "TOURNAMENT_RESULTS_PERMISSION_DENIED") return 403;
  if (code === "TOURNAMENT_RESULTS_AUTHORIZATION_CHECK_FAILED") return 503;
  if (NOT_FOUND_ERRORS.has(code)) return 404;
  if (BAD_REQUEST_ERRORS.has(code)) return 400;
  if (CONFLICT_ERRORS.has(code)) return 409;
  return 500;
}

export async function POST(request: Request) {
  if (!isValidCsrfRequest(request)) return errorResponse("INVALID_CSRF_REQUEST", 403, "en");

  let actor: Awaited<ReturnType<typeof getCurrentUser>>;
  try {
    actor = await getCurrentUser();
  } catch {
    return errorResponse("SERVICE_UNAVAILABLE", 503, "en");
  }
  if (!actor) return errorResponse("UNAUTHENTICATED", 401, "en");
  const language: Language = actor.preferredLanguage === "ar" ? "ar" : "en";

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return errorResponse("INVALID_JSON_BODY", 400, language);
  }
  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) return errorResponse("REQUEST_TOO_LARGE", 413, language);

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return errorResponse("INVALID_JSON_BODY", 400, language);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return errorResponse("INVALID_REQUEST_BODY", 400, language);

  const body = parsed as Record<string, unknown>;
  let action: Action;
  try {
    action = parseAction(body.action);
  } catch {
    return errorResponse("INVALID_ACTION", 400, language);
  }

  const allowedFields: Record<Action, readonly string[]> = {
    START_MATCH: ["matchId"],
    SUBMIT_RESULT: ["matchId", "winnerEntryId", "resolutionType", "resolutionReason", "entryAPoints", "entryBPoints", "evidenceReference"],
    APPROVE_RESULT: ["resultId"],
    REJECT_RESULT: ["resultId", "rejectionReason"],
    CORRECT_RESULT: ["resultId", "winnerEntryId", "resolutionType", "resolutionReason", "entryAPoints", "entryBPoints", "evidenceReference", "correctionReason"],
  };
  try {
    rejectUnknownFields(body, allowedFields[action]);
  } catch {
    return errorResponse("UNEXPECTED_REQUEST_FIELD", 400, language);
  }

  try {
    const allowed = await enforceRateLimit(`tournament-match-actions:${actor.id}:${action}`, 60, 60);
    if (!allowed) return errorResponse("RATE_LIMIT_EXCEEDED", 429, language);
  } catch {
    return errorResponse("SERVICE_UNAVAILABLE", 503, language);
  }

  try {
    let result: unknown;
    switch (action) {
      case "START_MATCH": {
        const matchId = requiredText(body.matchId, MAX_ID_LENGTH);
        result = await startTournamentMatch({ matchId, actorUserId: actor.id });
        break;
      }
      case "SUBMIT_RESULT": {
        const matchId = requiredText(body.matchId, MAX_ID_LENGTH);
        const winnerEntryId = requiredText(body.winnerEntryId, MAX_ID_LENGTH);
        const resolutionType = requiredText(body.resolutionType, 32);
        if (resolutionType !== "NORMAL" && resolutionType !== "WALKOVER" && resolutionType !== "DISQUALIFICATION") {
          throw new Error("INVALID_TOURNAMENT_RESULT_RESOLUTION_TYPE");
        }
        result = await submitTournamentMatchResult({
          matchId,
          actorUserId: actor.id,
          winnerEntryId,
          resolutionType,
          resolutionReason: optionalText(body.resolutionReason, MAX_REASON_LENGTH),
          entryAPoints: optionalPoints(body.entryAPoints),
          entryBPoints: optionalPoints(body.entryBPoints),
          evidenceReference: optionalText(body.evidenceReference, MAX_EVIDENCE_LENGTH),
        });
        break;
      }
      case "APPROVE_RESULT": {
        const resultId = requiredText(body.resultId, MAX_ID_LENGTH);
        result = await approveTournamentMatchResult({ resultId, actorUserId: actor.id });
        break;
      }
      case "REJECT_RESULT": {
        const resultId = requiredText(body.resultId, MAX_ID_LENGTH);
        const reason = requiredText(body.rejectionReason, MAX_REASON_LENGTH);
        result = await rejectTournamentMatchResult({ resultId, actorUserId: actor.id, reason });
        break;
      }
      case "CORRECT_RESULT": {
        const resultId = requiredText(body.resultId, MAX_ID_LENGTH);
        const winnerEntryId = requiredText(body.winnerEntryId, MAX_ID_LENGTH);
        const resolutionType = requiredText(body.resolutionType, 32);
        if (resolutionType !== "NORMAL" && resolutionType !== "WALKOVER" && resolutionType !== "DISQUALIFICATION") {
          throw new Error("INVALID_TOURNAMENT_RESULT_RESOLUTION_TYPE");
        }
        const correctionReason = requiredText(body.correctionReason, MAX_REASON_LENGTH);
        result = await correctTournamentMatchResult({
          resultId,
          actorUserId: actor.id,
          winnerEntryId,
          resolutionType,
          correctionReason,
          resolutionReason: optionalText(body.resolutionReason, MAX_REASON_LENGTH),
          entryAPoints: optionalPoints(body.entryAPoints),
          entryBPoints: optionalPoints(body.entryBPoints),
          evidenceReference: optionalText(body.evidenceReference, MAX_EVIDENCE_LENGTH),
        });
        break;
      }
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const prismaCode = getPrismaCode(error);
    if (prismaCode === "P2002" || prismaCode === "P2034") {
      return errorResponse("TOURNAMENT_MATCH_RESULT_DECISION_CONFLICT", 409, language);
    }
    if (error instanceof Error && (error.message === "INVALID_FIELD_TYPE" || error.message === "REQUIRED_FIELD_INVALID" || error.message === "OPTIONAL_FIELD_INVALID")) {
      return errorResponse(error.message, 400, language);
    }
    if (error instanceof Error) return errorResponse(error.message, serviceErrorStatus(error.message), language);
    return errorResponse("REQUEST_FAILED", 500, language);
  }
}
