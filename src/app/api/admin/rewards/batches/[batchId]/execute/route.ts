import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { beginPayoutOperation } from "@/lib/rewards/payout-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: {
    batchId: string;
  };
};

type ExecutePayoutBody = {
  idempotencyKey: string;
  reason: string;
};

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json(
    { error: code },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

function isExecutePayoutBody(value: unknown): value is ExecutePayoutBody {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const body = value as Record<string, unknown>;

  return (
    typeof body.idempotencyKey === "string" &&
    body.idempotencyKey.trim().length > 0 &&
    typeof body.reason === "string" &&
    body.reason.trim().length > 0
  );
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

  const batchId = params.batchId?.trim();

  if (!batchId) {
    return errorResponse("INVALID_PAYOUT_BATCH", 400);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_PAYOUT_REQUEST_BODY", 400);
  }

  if (!isExecutePayoutBody(body)) {
    return errorResponse("INVALID_PAYOUT_REQUEST_BODY", 400);
  }

  try {
    const operation = await beginPayoutOperation({
      executorUserId: actor.id,
      batchId,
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
        : "PAYOUT_EXECUTION_START_FAILED";

    const status =
      code === "PAYOUT_BATCH_NOT_FOUND"
        ? 404
        : code === "PAYOUT_EXECUTOR_NOT_CURRENT_OWNER"
          ? 403
          : code === "PLATFORM_OWNER_NOT_CONFIGURED"
            ? 503
            : code === "INVALID_PAYOUT_BATCH" ||
                code === "INVALID_PAYOUT_EXECUTOR" ||
                code === "INVALID_PAYOUT_IDEMPOTENCY_KEY" ||
                code === "INVALID_PAYOUT_REASON"
              ? 400
              : code === "PAYOUT_BATCH_NOT_APPROVED" ||
                  code === "PAYOUT_ITEMS_NOT_APPROVED" ||
                  code === "PAYOUT_IDEMPOTENCY_CONFLICT" ||
                  code === "EMPTY_PAYOUT_ITEMS"
                ? 409
                : 500;

    return errorResponse(code, status);
  }
}