import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { beginPayoutReversal } from "@/lib/rewards/payout-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: {
    operationId: string;
  };
};

type ReverseOperationBody = {
  idempotencyKey?: unknown;
  reason?: unknown;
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
  if (
    code === "ORIGINAL_PAYOUT_OPERATION_NOT_FOUND" ||
    code === "PAYOUT_OPERATION_NOT_FOUND"
  ) {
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
    code === "INVALID_ORIGINAL_OPERATION_ID" ||
    code === "INVALID_PAYOUT_IDEMPOTENCY_KEY" ||
    code === "INVALID_PAYOUT_REASON"
  ) {
    return 400;
  }

  if (
    code === "REVERSAL_SOURCE_NOT_COMPLETED" ||
    code === "REVERSAL_SOURCE_MUST_BE_PAYOUT" ||
    code === "REVERSAL_OPERATION_REQUIRED" ||
    code === "REVERSAL_REFERENCE_REQUIRED" ||
    code === "REVERSAL_MUST_EXACTLY_COVER_ORIGINAL_PAYOUT" ||
    code === "REVERSAL_ITEM_SCOPE_MISMATCH" ||
    code === "DUPLICATE_REVERSAL_ITEM" ||
    code === "DUPLICATE_ORIGINAL_PAYOUT_ITEM" ||
    code === "ACTIVE_REVERSAL_ALREADY_EXISTS" ||
    code === "PAYOUT_IDEMPOTENCY_CONFLICT" ||
    code === "POINTS_WALLET_SCOPE_MISMATCH" ||
    code === "INSUFFICIENT_POINTS_BALANCE"
  ) {
    return 409;
  }

  return 500;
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
      "INVALID_ORIGINAL_OPERATION_ID",
      400,
    );
  }

  let body: ReverseOperationBody;

  try {
    const parsed: unknown = await request.json();

    if (!isRecord(parsed)) {
      return errorResponse("INVALID_REQUEST_BODY", 400);
    }

    body = parsed as ReverseOperationBody;
  } catch {
    return errorResponse("INVALID_REQUEST_BODY", 400);
  }

  if (
    !isNonEmptyString(body.idempotencyKey) ||
    !isNonEmptyString(body.reason)
  ) {
    return errorResponse(
      "INVALID_REVERSAL_REQUEST",
      400,
    );
  }

  try {
    const operation = await beginPayoutReversal({
      executorUserId: actor.id,
      originalOperationId: operationId,
      idempotencyKey: body.idempotencyKey.trim(),
      reason: body.reason.trim(),
    });

    return NextResponse.json(
      { operation },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    const code =
      error instanceof Error
        ? error.message
        : "PAYOUT_REVERSAL_FAILED";

    return errorResponse(
      code,
      getErrorStatus(code),
    );
  }
}
