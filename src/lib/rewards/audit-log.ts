import { Prisma } from "@prisma/client";

type Transaction = Prisma.TransactionClient;

export type PayoutAuditAction =
  | "PAYOUT_OPERATION_STARTED"
  | "PAYOUT_EXTERNAL_TRANSFER_STARTED"
  | "PAYOUT_EXTERNAL_TRANSFER_UNKNOWN"
  | "PAYOUT_NO_TRANSFER_CONFIRMED"
  | "PAYOUT_OPERATION_FAILED"
  | "PAYOUT_OPERATION_COMPLETED"
  | "PAYOUT_OPERATION_CANCELLED"
  | "PAYOUT_REVERSAL_STARTED"
  | "PAYOUT_BATCH_APPROVED";

type PayoutAuditTargetType =
  | "REWARD_PAYOUT_OPERATION"
  | "REWARD_PAYOUT_BATCH";

type PayoutAuditOutcome =
  | "SUCCESS"
  | "FAILURE";

type PayoutOperationKind =
  | "PAYOUT"
  | "REVERSAL";

type PayoutOperationStatus =
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

type PayoutBatchStatus =
  | "PREPARED"
  | "APPROVED"
  | "PROCESSING"
  | "PAID"
  | "REJECTED";

type PayoutTransferState =
  | "NOT_REQUIRED"
  | "NOT_STARTED"
  | "STARTED"
  | "UNKNOWN"
  | "NO_TRANSFER_CONFIRMED"
  | "COMPLETED";

type PayoutAuditMetadata =
  | {
      operationKind: PayoutOperationKind;
      nextStatus: PayoutOperationStatus;
      itemCount: number;
    }
  | {
      operationKind: PayoutOperationKind;
      previousTransferState: PayoutTransferState;
      nextTransferState: PayoutTransferState;
    }
  | {
      operationKind: PayoutOperationKind;
      previousStatus: PayoutOperationStatus;
      nextStatus: PayoutOperationStatus;
      failureCode:
        | "EXTERNAL_TRANSFER_NOT_STARTED"
        | "TRANSFER_NOT_CONFIRMED"
        | "OPERATION_FAILED";
    }
  | {
      operationKind: PayoutOperationKind;
      nextStatus: "COMPLETED";
      proofCount: number;
    }
  | {
      operationKind: "PAYOUT";
      previousStatus: "PROCESSING";
      nextStatus: "CANCELLED";
    }
  | {
      operationKind: "REVERSAL";
      nextStatus: "PROCESSING";
    }
  | {
      previousStatus: PayoutBatchStatus;
      nextStatus: PayoutBatchStatus;
      itemCount: number;
    };

export interface AppendPayoutAuditLogInput {
  actorUserId: string | null;
  action: PayoutAuditAction;
  targetType: PayoutAuditTargetType;
  targetId: string;
  outcome: PayoutAuditOutcome;
  metadata: PayoutAuditMetadata;
}

export async function appendPayoutAuditLog(
  transaction: Transaction,
  input: AppendPayoutAuditLogInput,
): Promise<void> {
  if (
    !input.targetId.trim() ||
    (input.actorUserId !== null && !input.actorUserId.trim())
  ) {
    throw new Error("INVALID_PAYOUT_AUDIT_SCOPE");
  }

  await transaction.auditLog.create({
    data: {
      actorUserId: input.actorUserId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      outcome: input.outcome,
      metadata: input.metadata as Prisma.InputJsonObject,
    },
  });
}
