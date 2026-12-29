import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth-session";
import { isValidCsrfRequest } from "@/lib/csrf";
import { completePayoutOperation } from "@/lib/rewards/payout-service";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: {
    operationId: string;
  };
};

type PayoutProofKind = "PAYOUT" | "REFUND";
type RewardAssetType = "POINTS" | "CASH" | "GAME_CURRENCY";

type CompleteProofBody = {
  payoutItemId: string;
  proofKind: PayoutProofKind;
  provider: string;
  assetType: RewardAssetType;
  currencyCode: string | null;
  gameCurrencyName: string | null;
  externalReference: string;
  evidenceReference: string;
  amount: string | number;
};

type CompleteOperationBody = {
  proofs?: unknown;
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

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

function isRewardAssetType(value: unknown): value is RewardAssetType {
  return (
    value === "POINTS" ||
    value === "CASH" ||
    value === "GAME_CURRENCY"
  );
}

function isPayoutProofKind(value: unknown): value is PayoutProofKind {
  return value === "PAYOUT" || value === "REFUND";
}

function isValidAmount(value: unknown): value is string | number {
  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  return typeof value === "number" && Number.isFinite(value);
}

function parseProof(
  value: unknown,
): CompleteProofBody | null {
  if (!isRecord(value)) {
    return null;
  }

  if (
    !isNonEmptyString(value.payoutItemId) ||
    !isPayoutProofKind(value.proofKind) ||
    !isNonEmptyString(value.provider) ||
    !isRewardAssetType(value.assetType) ||
    !isNullableString(value.currencyCode) ||
    !isNullableString(value.gameCurrencyName) ||
    !isNonEmptyString(value.externalReference) ||
    !isNonEmptyString(value.evidenceReference) ||
    !isValidAmount(value.amount)
  ) {
    return null;
  }

  return {
    payoutItemId: value.payoutItemId.trim(),
    proofKind: value.proofKind,
    provider: value.provider.trim(),
    assetType: value.assetType,
    currencyCode:
      typeof value.currencyCode === "string"
        ? value.currencyCode.trim()
        : null,
    gameCurrencyName:
      typeof value.gameCurrencyName === "string"
        ? value.gameCurrencyName.trim()
        : null,
    externalReference: value.externalReference.trim(),
    evidenceReference: value.evidenceReference.trim(),
    amount: value.amount,
  };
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
    code === "INVALID_PLATFORM_OWNER" ||
    code === "INVALID_PAYOUT_PROOF_ID" ||
    code === "INVALID_PAYOUT_PROOF_ITEM" ||
    code === "INVALID_PAYOUT_PROOF_OPERATION" ||
    code === "INVALID_PAYOUT_PROOF_PROVIDER" ||
    code === "INVALID_PAYOUT_PROOF_EXTERNAL_REFERENCE" ||
    code === "INVALID_PAYOUT_PROOF_EVIDENCE" ||
    code === "INVALID_PAYOUT_PROOF_VERIFIER" ||
    code === "INVALID_PAYOUT_PROOF_VERIFIED_AT" ||
    code === "INVALID_PAYOUT_PROOF_KIND" ||
    code === "INVALID_PAYOUT_AMOUNT"
  ) {
    return 400;
  }

  if (
    code === "PAYOUT_OPERATION_NOT_PROCESSING" ||
    code === "PAYOUT_BATCH_STATUS_MISMATCH" ||
    code === "PAYOUT_ITEM_STATUS_MISMATCH" ||
    code === "POINTS_PAYOUT_TRANSFER_STATE_MISMATCH" ||
    code === "EXTERNAL_TRANSFER_NOT_STARTED" ||
    code === "INVALID_EXTERNAL_TRANSFER_TRANSITION" ||
    code === "INVALID_EXTERNAL_TRANSFER_STATE" ||
    code === "PAYOUT_PROOF_OPERATION_MISMATCH" ||
    code === "PAYOUT_PROOF_NOT_VERIFIED_BY_PLATFORM_OWNER" ||
    code === "PAYOUT_PROOF_ITEM_OUTSIDE_OPERATION" ||
    code === "PAYOUT_PROOF_KIND_MISMATCH" ||
    code === "PAYOUT_PROOF_SCOPE_MISMATCH" ||
    code === "DUPLICATE_PAYOUT_PROOF" ||
    code === "MISSING_REQUIRED_PAYOUT_PROOF" ||
    code === "POINTS_PAYOUT_CANNOT_HAVE_EXTERNAL_PROOF" ||
    code === "EMPTY_PAYOUT_ITEMS" ||
    code === "DUPLICATE_PAYOUT_ITEM" ||
    code === "PAYOUT_LEDGER_OPERATION_MISMATCH" ||
    code === "PAYOUT_LEDGER_ITEM_MISMATCH" ||
    code === "PAYOUT_LEDGER_SCOPE_MISMATCH" ||
    code === "MISSING_PAYOUT_LEDGER_ENTRY" ||
    code === "DUPLICATE_PAYOUT_LEDGER_ENTRY" ||
    code === "INVALID_PAYOUT_LEDGER_DIRECTION" ||
    code === "INVALID_REVERSAL_LEDGER_DIRECTION" ||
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
    return errorResponse("INVALID_PAYOUT_OPERATION_ID", 400);
  }

  let body: CompleteOperationBody;

  try {
    const parsed: unknown = await request.json();

    if (!isRecord(parsed)) {
      return errorResponse("INVALID_REQUEST_BODY", 400);
    }

    body = parsed as CompleteOperationBody;
  } catch {
    return errorResponse("INVALID_REQUEST_BODY", 400);
  }

  const rawProofs = body.proofs ?? [];

  if (!Array.isArray(rawProofs)) {
    return errorResponse("INVALID_PAYOUT_PROOFS", 400);
  }

  const proofs: CompleteProofBody[] = [];

  for (const rawProof of rawProofs) {
    const proof = parseProof(rawProof);

    if (!proof) {
      return errorResponse("INVALID_PAYOUT_PROOF", 400);
    }

    proofs.push(proof);
  }

  const verifiedAt = new Date();

  try {
    const operation = await completePayoutOperation({
      executorUserId: actor.id,
      operationId,
      proofs: proofs.map((proof) => ({
        id: randomUUID(),
        operationId,
        payoutItemId: proof.payoutItemId,
        proofKind: proof.proofKind,
        provider: proof.provider,
        assetType: proof.assetType,
        currencyCode: proof.currencyCode,
        gameCurrencyName: proof.gameCurrencyName,
        externalReference: proof.externalReference,
        evidenceReference: proof.evidenceReference,
        amount: proof.amount,
        verifiedByUserId: actor.id,
        verifiedAt,
      })),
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
        : "PAYOUT_OPERATION_COMPLETION_FAILED";

    return errorResponse(code, getErrorStatus(code));
  }
}
