import { NextResponse } from "next/server";
import { adminApiAuthorization } from "@/lib/admin-authorization";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { changeTournamentEntryStatus } from "@/lib/tournaments/entry-admin-service";

export const dynamic = "force-dynamic";

type RouteContext = { params: { entryId: string } };

function errorResponse(error: string, status: number) {
  return NextResponse.json({ error }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request, { params }: RouteContext) {
  const authorizationError = await adminApiAuthorization("tournaments.entries.manage");
  if (authorizationError) return authorizationError;

  const actor = await getCurrentUser();
  if (!actor) return errorResponse("UNAUTHENTICATED", 401);

  if (!isValidCsrfRequest(request)) return errorResponse("INVALID_CSRF_REQUEST", 403);

  const entryId = params.entryId?.trim();
  if (!entryId) return errorResponse("INVALID_TOURNAMENT_ENTRY", 400);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON_BODY", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return errorResponse("INVALID_REQUEST_BODY", 400);
  }

  const record = body as Record<string, unknown>;
  if (Object.keys(record).some((key) => key !== "action" && key !== "reason")) {
    return errorResponse("UNEXPECTED_REQUEST_FIELD", 400);
  }
  if (record.action !== "DISQUALIFY" && record.action !== "REINSTATE") {
    return errorResponse("INVALID_TOURNAMENT_ENTRY_ACTION", 400);
  }
  if (record.reason !== undefined && typeof record.reason !== "string") {
    return errorResponse("INVALID_REASON", 400);
  }
  const reason = typeof record.reason === "string" ? record.reason.trim() : undefined;
  if (record.action === "DISQUALIFY" && !reason) {
    return errorResponse("DISQUALIFICATION_REASON_REQUIRED", 400);
  }
  if (reason && reason.length > 500) return errorResponse("REASON_TOO_LONG", 400);

  try {
    const result = await changeTournamentEntryStatus({
      entryId,
      actorUserId: actor.id,
      action: record.action,
      reason,
    });
    return NextResponse.json({ status: result.status }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "TOURNAMENT_ENTRY_CHANGE_FAILED";
    const status =
      code === "TOURNAMENT_ENTRY_NOT_FOUND" || code === "TOURNAMENT_NOT_FOUND" ? 404 :
      code === "DISQUALIFICATION_REASON_REQUIRED" || code === "REASON_TOO_LONG" ||
      code === "INVALID_TOURNAMENT_ENTRY_ACTION" || code === "INVALID_TOURNAMENT_ENTRY_SCOPE" ? 400 :
      code === "TOURNAMENT_REINSTATEMENT_CLOSED" || code === "TOURNAMENT_CAPACITY_FULL" ||
      code === "TOURNAMENT_ENTRY_STATUS_CONFLICT" || code === "TOURNAMENT_ENTRY_NOT_DISQUALIFIABLE" ||
      code === "TOURNAMENT_ENTRY_NOT_DISQUALIFIED" || code === "TOURNAMENT_ENTRY_REINSTATEMENT_HISTORY_INVALID" ? 409 : 500;
    return errorResponse(code, status);
  }
}
