import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { cancelPayoutOperation } from "@/lib/rewards/payout-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: {
    operationId: string;
  };
};

type CancelOperationBody = {
  cancellationReason?: unknown;
};

function errorResponse(
  code: string,
  status: number,
): NextResponse {
  return NextResponse.json(
    { error: code },
    {
      status,
      headers: { "Cache-Control": "no-store" },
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

function isNonEmptyString(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0
  );
}

function getErrorStatus(code: string): number {
  if (code === "PAYOUT_OPERATION_NOT_FOUND") {
    return 404;
  }

  if (code === "PAYOUT_EXECUTOR_NOT_CURRENT_OWNER") {
    return 403;
  }

  if (code === "PLATFORM_OWNER_NOT_CONFIGURED") {
    return 503;
  }

  if (
    code === "INVALID_PAYOUT_EXECUTOR" ||
    code === "INVALID_PAYOUT_OPERATION_ID" ||
    code === "PAYOUT_CANCELLATION_REASON_REQUIRED"
  ) {
    return 400;
  }

  if (
    code === "PAYOUT_CANCELLATION_KIND_NOT_SUPPORTED" ||
    code === "PAYOUT_BATCH_STATUS_MISMATCH" ||
    code === "PAYOUT_ITEM_STATUS_MISMATCH" ||
    code === "PAYOUT_CANCELLATION_SOURCE_NOT_PROCESSING" ||
    code === "PAYOUT_CANCELLATION_TARGET_NOT_CANCELLED" ||
    code === "PAYOUT_CANCELLATION_INVALID_EXTERNAL_TRANSFER_STATE" ||
    code === "PAYOUT_CANCELLATION_EXTERNAL_TRANSFER_MAY_HAVE_OCCURRED"
  ) {
    return 409;
  }

  return 500;
}

function getSafeErrorCode(error: unknown): string {
  const code =
    error instanceof Error ? error.message : "";

  const knownCodes = new Set([
    "PAYOUT_OPERATION_NOT_FOUND",
    "PAYOUT_EXECUTOR_NOT_CURRENT_OWNER",
    "PLATFORM_OWNER_NOT_CONFIGURED",
    "INVALID_PAYOUT_EXECUTOR",
    "INVALID_PAYOUT_OPERATION_ID",
    "PAYOUT_CANCELLATION_REASON_REQUIRED",
    "PAYOUT_CANCELLATION_KIND_NOT_SUPPORTED",
    "PAYOUT_BATCH_STATUS_MISMATCH",
    "PAYOUT_ITEM_STATUS_MISMATCH",
    "PAYOUT_CANCELLATION_SOURCE_NOT_PROCESSING",
    "PAYOUT_CANCELLATION_TARGET_NOT_CANCELLED",
    "PAYOUT_CANCELLATION_INVALID_EXTERNAL_TRANSFER_STATE",
    "PAYOUT_CANCELLATION_EXTERNAL_TRANSFER_MAY_HAVE_OCCURRED",
  ]);

  return knownCodes.has(code)
    ? code
    : "PAYOUT_OPERATION_CANCELLATION_FAILED";
}

export async function POST(
  request: Request,
  { params }: RouteContext,
) {
  const actor = await getCurrentUser();

  if (!actor) {
    return errorResponse("UNAUTHENTICATED", 401);
  }

  if (!isValidCsrfRequest(request)) {
    return errorResponse("INVALID_CSRF_REQUEST", 403);
  }

  const operationId = params.operationId?.trim();

  if (!operationId) {
    return errorResponse(
      "INVALID_PAYOUT_OPERATION_ID",
      400,
    );
  }

  let body: CancelOperationBody;

  try {
    const parsed: unknown = await request.json();

    if (!isRecord(parsed)) {
      return errorResponse("INVALID_REQUEST_BODY", 400);
    }

    const keys = Object.keys(parsed);

    if (
      keys.length !== 1 ||
      keys[0] !== "cancellationReason"
    ) {
      return errorResponse("INVALID_REQUEST_BODY", 400);
    }

    body = parsed as CancelOperationBody;
  } catch {
    return errorResponse("INVALID_REQUEST_BODY", 400);
  }

  if (!isNonEmptyString(body.cancellationReason)) {
    return errorResponse(
      "PAYOUT_CANCELLATION_REASON_REQUIRED",
      400,
    );
  }

  try {
    const operation = await cancelPayoutOperation({
      executorUserId: actor.id,
      operationId,
      cancellationReason: body.cancellationReason.trim(),
    });

    return NextResponse.json(
      { operation },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    const code = getSafeErrorCode(error);

    return errorResponse(
      code,
      getErrorStatus(code),
    );
  }
}
