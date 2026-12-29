import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import {
  confirmNoPayoutTransfer,
  markPayoutExternalTransferUnknown,
} from "@/lib/rewards/payout-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: {
    operationId: string;
  };
};

type TransferStateRequest = {
  state?: unknown;
  evidence?: unknown;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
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
    code === "INVALID_PAYOUT_OPERATION_ID" ||
    code === "INVALID_PAYOUT_EXECUTOR" ||
    code === "NO_TRANSFER_EVIDENCE_REQUIRED"
  ) {
    return 400;
  }

  if (
    code === "PAYOUT_OPERATION_NOT_PROCESSING" ||
    code === "INVALID_EXTERNAL_TRANSFER_TRANSITION" ||
    code === "INVALID_EXTERNAL_TRANSFER_STATE" ||
    code === "NO_TRANSFER_VERIFIER_REQUIRED" ||
    code === "NO_TRANSFER_VERIFIED_AT_REQUIRED" ||
    code === "INVALID_NO_TRANSFER_VERIFIED_AT"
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
    return errorResponse("INVALID_PAYOUT_OPERATION_ID", 400);
  }

  let body: TransferStateRequest;

  try {
    const parsed: unknown = await request.json();

    if (!isRecord(parsed)) {
      return errorResponse("INVALID_REQUEST_BODY", 400);
    }

    body = parsed as TransferStateRequest;
  } catch {
    return errorResponse("INVALID_REQUEST_BODY", 400);
  }

  try {
    if (body.state === "UNKNOWN") {
      const operation = await markPayoutExternalTransferUnknown({
        executorUserId: actor.id,
        operationId,
      });

      return NextResponse.json(
        { operation },
        {
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    if (body.state === "NO_TRANSFER_CONFIRMED") {
      if (
        typeof body.evidence !== "string" ||
        body.evidence.trim().length === 0
      ) {
        return errorResponse("NO_TRANSFER_EVIDENCE_REQUIRED", 400);
      }

      const operation = await confirmNoPayoutTransfer({
        executorUserId: actor.id,
        operationId,
        evidence: body.evidence,
      });

      return NextResponse.json(
        { operation },
        {
          headers: { "Cache-Control": "no-store" },
        },
      );
    }

    return errorResponse("INVALID_EXTERNAL_TRANSFER_STATE", 400);
  } catch (error) {
    const code =
      error instanceof Error
        ? error.message
        : "PAYOUT_TRANSFER_STATE_UPDATE_FAILED";

    return errorResponse(code, getErrorStatus(code));
  }
}
