import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { markPayoutExternalTransferStarted } from "@/lib/rewards/payout-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: {
    operationId: string;
  };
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
    return errorResponse("INVALID_PAYOUT_OPERATION_ID", 400);
  }

  try {
    const operation = await markPayoutExternalTransferStarted({
      executorUserId: actor.id,
      operationId,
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
        : "PAYOUT_EXTERNAL_TRANSFER_START_FAILED";

    const status =
      code === "PAYOUT_OPERATION_NOT_FOUND"
        ? 404
        : code === "PAYOUT_EXECUTOR_NOT_CURRENT_OWNER"
          ? 403
          : code === "PLATFORM_OWNER_NOT_CONFIGURED"
            ? 503
            : code === "INVALID_PAYOUT_OPERATION_ID" ||
                code === "INVALID_PAYOUT_EXECUTOR"
              ? 400
              : code === "PAYOUT_OPERATION_NOT_PROCESSING" ||
                  code === "INVALID_EXTERNAL_TRANSFER_TRANSITION" ||
                  code === "EXTERNAL_TRANSFER_NOT_REQUIRED"
                ? 409
                : 500;

    return errorResponse(code, status);
  }
}
