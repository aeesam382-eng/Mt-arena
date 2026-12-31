import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { updateTournament } from "@/lib/tournaments/tournament-edit-service";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } };
type JsonRecord = Record<string, unknown>;

type ErrorDefinition = { status: number; ar: string; en: string };

const ERROR_DEFINITIONS: Record<string, ErrorDefinition> = {
  UNAUTHENTICATED: { status: 401, ar: "يجب تسجيل الدخول أولاً.", en: "Authentication is required." },
  INVALID_CSRF_REQUEST: { status: 403, ar: "تعذر التحقق من مصدر الطلب.", en: "The request origin could not be verified." },
  TOURNAMENT_ADMIN_PERMISSION_REQUIRED: { status: 403, ar: "لا تملك صلاحية إدارة البطولة.", en: "You are not allowed to manage this tournament." },
  TOURNAMENT_NOT_FOUND: { status: 404, ar: "البطولة غير موجودة.", en: "The tournament was not found." },
  TOURNAMENT_COMMUNITY_NOT_FOUND: { status: 404, ar: "المجتمع المحدد غير موجود.", en: "The selected community was not found." },
  TOURNAMENT_COMPLETED: { status: 409, ar: "لا يمكن تعديل بطولة مكتملة.", en: "A completed tournament cannot be edited." },
  TOURNAMENT_CANCELLED: { status: 409, ar: "لا يمكن تعديل بطولة ملغاة.", en: "A cancelled tournament cannot be edited." },
  TOURNAMENT_STRUCTURE_LOCKED: { status: 409, ar: "بنية البطولة مقفلة ولا يمكن تغييرها الآن.", en: "The tournament structure is locked and cannot be changed now." },
  TOURNAMENT_DATES_LOCKED: { status: 409, ar: "مواعيد البطولة مقفلة ولا يمكن تغييرها الآن.", en: "The tournament dates are locked and cannot be changed now." },
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorResponse(code: string, fallbackStatus = 400) {
  const definition = ERROR_DEFINITIONS[code];
  return NextResponse.json(
    {
      error: definition ? code : "INVALID_TOURNAMENT_UPDATE",
      message: definition
        ? { ar: definition.ar, en: definition.en }
        : { ar: "بيانات تعديل البطولة غير صالحة.", en: "The tournament update data is invalid." },
    },
    { status: definition?.status ?? fallbackStatus, headers: { "Cache-Control": "no-store" } },
  );
}

function isIsoDateString(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && /^\d{4}-\d{2}-\d{2}T/.test(value);
}

function parseNullableDate(value: unknown): Date | null | undefined {
  if (value === null) return null;
  if (!isIsoDateString(value)) return undefined;
  return new Date(value);
}

export async function PUT(request: Request, { params }: RouteContext) {
  const actor = await getCurrentUser();
  if (!actor) return errorResponse("UNAUTHENTICATED", 401);
  if (!isValidCsrfRequest(request)) return errorResponse("INVALID_CSRF_REQUEST", 403);

  const tournamentId = params.id?.trim();
  if (!tournamentId) {
    return NextResponse.json(
      { error: "INVALID_TOURNAMENT_ID", message: { ar: "معرف البطولة غير صالح.", en: "The tournament identifier is invalid." } },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON_BODY");
  }
  if (!isRecord(body)) return errorResponse("INVALID_REQUEST_BODY");

  const requiredStrings = ["communityId", "titleEn", "titleAr", "descriptionEn", "descriptionAr"] as const;
  if (requiredStrings.some((key) => typeof body[key] !== "string")) return errorResponse("INVALID_REQUEST_BODY");
  if (body.format !== "SOLO" && body.format !== "TEAM") return errorResponse("INVALID_REQUEST_BODY");
  if (typeof body.capacity !== "number" || !Number.isInteger(body.capacity)) return errorResponse("INVALID_REQUEST_BODY");

  if (body.teamSize !== undefined && body.teamSize !== null && typeof body.teamSize !== "number") {
    return errorResponse("INVALID_REQUEST_BODY");
  }
  if (body.teamSize !== undefined && body.teamSize !== null && !Number.isInteger(body.teamSize)) {
    return errorResponse("INVALID_REQUEST_BODY");
  }
  if (body.rulesEn !== undefined && body.rulesEn !== null && typeof body.rulesEn !== "string") {
    return errorResponse("INVALID_REQUEST_BODY");
  }
  if (body.rulesAr !== undefined && body.rulesAr !== null && typeof body.rulesAr !== "string") {
    return errorResponse("INVALID_REQUEST_BODY");
  }

  const registrationOpensAt = parseNullableDate(body.registrationOpensAt);
  const registrationClosesAt = parseNullableDate(body.registrationClosesAt);
  const startsAt = parseNullableDate(body.startsAt);
  const endsAt = body.endsAt === undefined ? null : parseNullableDate(body.endsAt);
  if (
    registrationOpensAt === undefined ||
    !(registrationClosesAt instanceof Date) ||
    !(startsAt instanceof Date) ||
    endsAt === undefined
  ) {
    return errorResponse("INVALID_REQUEST_BODY");
  }

  try {
    await updateTournament({
      tournamentId,
      actorUserId: actor.id,
      communityId: body.communityId as string,
      titleEn: body.titleEn as string,
      titleAr: body.titleAr as string,
      descriptionEn: body.descriptionEn as string,
      descriptionAr: body.descriptionAr as string,
      rulesEn: body.rulesEn as string | null | undefined,
      rulesAr: body.rulesAr as string | null | undefined,
      format: body.format,
      teamSize: body.teamSize as number | null | undefined,
      capacity: body.capacity,
      registrationOpensAt,
      registrationClosesAt,
      startsAt,
      endsAt,
    });

    return NextResponse.json(
      { status: "UPDATED" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const code = error instanceof Error ? error.message : "TOURNAMENT_UPDATE_FAILED";
    const definition = ERROR_DEFINITIONS[code];
    return errorResponse(code, definition?.status ?? 400);
  }
}
