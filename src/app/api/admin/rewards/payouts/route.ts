import { NextResponse } from "next/server";
import type {
  Prisma,
  RewardPayoutOperationStatus,
  RewardPayoutStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  PlatformOwnerAuthorizationError,
  requireCurrentPlatformOwner,
} from "@/lib/rewards/payout-authorization";

export const dynamic = "force-dynamic";

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_NUMBER = 10_000;
const MAX_AUDIT_LOGS = 30;
const STALE_PROCESSING_THRESHOLD_MINUTES = 15;
const STALE_PROCESSING_THRESHOLD_MS =
  STALE_PROCESSING_THRESHOLD_MINUTES * 60 * 1000;

const SAFE_AUDIT_METADATA_KEYS = new Set([
  "operationKind",
  "nextStatus",
  "itemCount",
  "previousTransferState",
  "nextTransferState",
  "previousStatus",
  "failureCode",
  "proofCount",
]);

const PAYOUT_STATUSES = new Set<RewardPayoutStatus>([
  "DRAFT",
  "PREPARED",
  "APPROVED",
  "PROCESSING",
  "PAID",
  "REJECTED",
  "CLAIM_EXPIRED",
  "REVERSED",
]);

const OPERATION_STATUSES = new Set<RewardPayoutOperationStatus>([
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);

type Pagination = {
  page: number;
  limit: number;
  skip: number;
};

type PaginationResult = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type QueryResult<T> = {
  data: T[];
  pagination: PaginationResult;
};

type SafeAuditMetadata = Record<
  string,
  string | number | boolean | null
>;

function getSafeAuditMetadata(
  metadata: Prisma.JsonValue | null,
): SafeAuditMetadata {
  if (
    metadata === null ||
    Array.isArray(metadata) ||
    typeof metadata !== "object"
  ) {
    return {};
  }

  const safeMetadata: SafeAuditMetadata = {};

  for (const key of SAFE_AUDIT_METADATA_KEYS) {
    const value = metadata[key];

    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      safeMetadata[key] = value;
    }
  }

  return safeMetadata;
}

function errorResponse(code: string, status: number): NextResponse {
  return NextResponse.json(
    { error: code },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

function parsePositiveInteger(
  value: string | null,
  fallback: number,
  maximum: number,
): number | null {
  if (value === null) {
    return fallback;
  }

  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const parsed = Number(value);

  if (
    !Number.isSafeInteger(parsed) ||
    parsed < 1 ||
    parsed > maximum
  ) {
    return null;
  }

  return parsed;
}

function parsePagination(
  params: URLSearchParams,
  pageKey: string,
): Pagination | null {
  const page = parsePositiveInteger(
    params.get(pageKey),
    1,
    MAX_PAGE_NUMBER,
  );

  const limit = parsePositiveInteger(
    params.get("limit"),
    DEFAULT_PAGE_SIZE,
    MAX_PAGE_SIZE,
  );

  if (page === null || limit === null) {
    return null;
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

function parsePayoutStatus(
  value: string | null,
): RewardPayoutStatus | undefined | null {
  if (value === null) {
    return undefined;
  }

  return PAYOUT_STATUSES.has(value as RewardPayoutStatus)
    ? (value as RewardPayoutStatus)
    : null;
}

function parseOperationStatus(
  value: string | null,
): RewardPayoutOperationStatus | undefined | null {
  if (value === null) {
    return undefined;
  }

  return OPERATION_STATUSES.has(
    value as RewardPayoutOperationStatus,
  )
    ? (value as RewardPayoutOperationStatus)
    : null;
}

function paginationResult(
  page: number,
  limit: number,
  total: number,
): PaginationResult {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
  };
}

function getAuthorizationErrorResponse(
  error: PlatformOwnerAuthorizationError,
): NextResponse {
  switch (error.code) {
    case "UNAUTHENTICATED":
      return errorResponse("UNAUTHENTICATED", 401);

    case "PLATFORM_OWNER_NOT_CONFIGURED":
      return errorResponse(
        "PLATFORM_OWNER_NOT_CONFIGURED",
        503,
      );

    case "NOT_PLATFORM_OWNER":
      return errorResponse("NOT_PLATFORM_OWNER", 403);

    case "PLATFORM_OWNER_AUTH_CHECK_FAILED":
    default:
      return errorResponse(
        "PLATFORM_OWNER_AUTH_CHECK_FAILED",
        503,
      );
  }
}

export async function GET(request: Request) {
  try {
    await requireCurrentPlatformOwner();
  } catch (error) {
    if (error instanceof PlatformOwnerAuthorizationError) {
      return getAuthorizationErrorResponse(error);
    }

    return errorResponse(
      "PLATFORM_OWNER_AUTH_CHECK_FAILED",
      503,
    );
  }

  try {
    const params = new URL(request.url).searchParams;

    const batchStatus = parsePayoutStatus(
      params.get("batchStatus"),
    );
    const itemStatus = parsePayoutStatus(
      params.get("itemStatus"),
    );
    const operationStatus = parseOperationStatus(
      params.get("operationStatus"),
    );

    if (
      batchStatus === null ||
      itemStatus === null ||
      operationStatus === null
    ) {
      return errorResponse("INVALID_PAYOUT_STATUS_FILTER", 400);
    }

    const batchPagination = parsePagination(
      params,
      "batchPage",
    );
    const itemPagination = parsePagination(
      params,
      "itemPage",
    );
    const operationPagination = parsePagination(
      params,
      "operationPage",
    );

    if (
      !batchPagination ||
      !itemPagination ||
      !operationPagination
    ) {
      return errorResponse("INVALID_PAGINATION", 400);
    }

    const batchWhere = batchStatus
      ? { status: batchStatus }
      : {};

    const itemWhere = itemStatus
      ? { status: itemStatus }
      : {};

    const operationWhere = operationStatus
      ? { status: operationStatus }
      : {};

    const staleProcessingBefore = new Date(
      Date.now() - STALE_PROCESSING_THRESHOLD_MS,
    );

    const [
      batches,
      batchTotal,
      items,
      itemTotal,
      operations,
      operationTotal,
      auditLogs,
      staleProcessingCount,
      failedCount,
      unknownCount,
    ] = await Promise.all([
      prisma.rewardPayoutBatch.findMany({
        where: batchWhere,
        select: {
          id: true,
          batchKey: true,
          status: true,
          assetType: true,
          approvedAt: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [
          { createdAt: "desc" },
          { id: "desc" },
        ],
        skip: batchPagination.skip,
        take: batchPagination.limit,
      }),

      prisma.rewardPayoutBatch.count({
        where: batchWhere,
      }),

      prisma.rewardPayoutItem.findMany({
        where: itemWhere,
        select: {
          id: true,
          batchId: true,
          userId: true,
          communityId: true,
          assetType: true,
          currencyCode: true,
          gameCurrencyName: true,
          amount: true,
          status: true,
          paidAt: true,
          createdAt: true,
          updatedAt: true,

          // Used internally only to calculate the public boolean.
          gamePlayerIdConfirmedAt: true,
        },
        orderBy: [
          { createdAt: "desc" },
          { id: "desc" },
        ],
        skip: itemPagination.skip,
        take: itemPagination.limit,
      }),

      prisma.rewardPayoutItem.count({
        where: itemWhere,
      }),

      prisma.rewardPayoutOperation.findMany({
        where: operationWhere,
        select: {
          id: true,
          batchId: true,
          kind: true,
          status: true,
          externalTransferState: true,
          createdAt: true,
          updatedAt: true,
          completedAt: true,
          cancelledAt: true,
        },
        orderBy: [
          { createdAt: "desc" },
          { id: "desc" },
        ],
        skip: operationPagination.skip,
        take: operationPagination.limit,
      }),

      prisma.rewardPayoutOperation.count({
        where: operationWhere,
      }),

      prisma.auditLog.findMany({
        where: {
          action: {
            startsWith: "PAYOUT_",
          },
          targetType: {
            in: [
              "REWARD_PAYOUT_OPERATION",
              "REWARD_PAYOUT_BATCH",
            ],
          },
        },
        select: {
          action: true,
          outcome: true,
          targetType: true,
          metadata: true,
          createdAt: true,
        },
        orderBy: [
          { createdAt: "desc" },
          { id: "desc" },
        ],
        take: MAX_AUDIT_LOGS,
      }),

      prisma.rewardPayoutOperation.count({
        where: {
          status: "PROCESSING",
          updatedAt: {
            lt: staleProcessingBefore,
          },
        },
      }),

      prisma.rewardPayoutOperation.count({
        where: {
          status: "FAILED",
        },
      }),

      prisma.rewardPayoutOperation.count({
        where: {
          externalTransferState: "UNKNOWN",
        },
      }),
    ]);

    const responseItems = items.map((item) => ({
      id: item.id,
      batchId: item.batchId,
      assetType: item.assetType,
      currencyCode: item.currencyCode,
      gameCurrencyName: item.gameCurrencyName,
      amount: item.amount,
      status: item.status,
      paidAt: item.paidAt,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      gamePlayerIdConfirmed:
        item.gamePlayerIdConfirmedAt !== null,
    }));

    const responseAuditLogs = auditLogs.map((auditLog) => ({
      event: auditLog.action,
      outcome: auditLog.outcome,
      createdAt: auditLog.createdAt,
      targetType: auditLog.targetType,
      metadata: getSafeAuditMetadata(auditLog.metadata),
    }));

    const result: {
      batches: QueryResult<(typeof batches)[number]>;
      items: QueryResult<(typeof responseItems)[number]>;
      operations: QueryResult<(typeof operations)[number]>;
      auditLogs: typeof responseAuditLogs;
      monitoring: {
        staleProcessingCount: number;
        staleProcessingThresholdMinutes: number;
        failedCount: number;
        unknownCount: number;
      };
    } = {
      batches: {
        data: batches,
        pagination: paginationResult(
          batchPagination.page,
          batchPagination.limit,
          batchTotal,
        ),
      },
      items: {
        data: responseItems,
        pagination: paginationResult(
          itemPagination.page,
          itemPagination.limit,
          itemTotal,
        ),
      },
      operations: {
        data: operations,
        pagination: paginationResult(
          operationPagination.page,
          operationPagination.limit,
          operationTotal,
        ),
      },
      auditLogs: responseAuditLogs,
      monitoring: {
        staleProcessingCount,
        staleProcessingThresholdMinutes:
          STALE_PROCESSING_THRESHOLD_MINUTES,
        failedCount,
        unknownCount,
      },
    };

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof PlatformOwnerAuthorizationError) {
      return getAuthorizationErrorResponse(error);
    }

    return errorResponse("PAYOUTS_READ_FAILED", 500);
  }
}
