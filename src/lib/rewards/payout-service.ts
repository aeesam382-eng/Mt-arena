import { randomUUID } from "node:crypto";
import { Prisma, type RewardPayoutOperation } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createFinalFingerprint, createIntentFingerprint, type PayoutIntentItem, type PayoutProofFingerprintInput, type RewardPayoutKind } from "./fingerprints";
import { validateExternalTransferTransition, validatePayoutLedgerCompatibility, validatePayoutProofScope, validatePayoutScope, validatePayoutCancellationTransition, validateReversalScope, type ExternalTransferState, type PayoutProofInput } from "./payout-validation";
import { appendRewardLedgerEntry } from "./ledger";
import { appendPayoutAuditLog } from "./audit-log";

type Transaction = Prisma.TransactionClient;
type OperationWithRelations = RewardPayoutOperation & { batch: { id: string; status: string; items: Array<{ id: string; batchId: string; userId: string; communityId: string; assetType: "POINTS" | "CASH" | "GAME_CURRENCY"; currencyCode: string | null; gameCurrencyName: string | null; amount: Prisma.Decimal; status: string; paidAt: Date | null }> } };
export type BeginPayoutOperationInput = { executorUserId: string; batchId: string; idempotencyKey: string; reason: string };
export type BeginPayoutReversalInput = { executorUserId: string; originalOperationId: string; idempotencyKey: string; reason: string };
export type MarkPayoutExternalTransferInput = { executorUserId: string; operationId: string };
export type ConfirmNoPayoutTransferInput = { executorUserId: string; operationId: string; evidence: string };
export type FailPayoutOperationInput = { executorUserId: string; operationId: string; failureReason: string };
export type CompletePayoutOperationInput = { executorUserId: string; operationId: string; proofs: readonly PayoutProofInput[] };

function requireText(value: string, code: string): string {
  if (typeof value !== "string" || value.trim().length === 0) throw new Error(code);
  return value.trim();
}
function toIntentItems(items: OperationWithRelations["batch"]["items"]): PayoutIntentItem[] {
  return items.map((item) => ({ payoutItemId: item.id, userId: item.userId, communityId: item.communityId, assetType: item.assetType, amount: item.amount.toString(), currencyCode: item.currencyCode, gameCurrencyName: item.gameCurrencyName }));
}
function isPointsOnly(items: readonly PayoutIntentItem[]): boolean {
  return items.length > 0 && items.every((item) => item.assetType === "POINTS");
}
function expectedInitialTransferState(items: readonly PayoutIntentItem[]): ExternalTransferState {
  return isPointsOnly(items) ? "NOT_REQUIRED" : "NOT_STARTED";
}
function assertOperationProcessing(operation: RewardPayoutOperation): void {
  if (operation.status !== "PROCESSING") throw new Error("PAYOUT_OPERATION_NOT_PROCESSING");
}
async function lockCurrentOwner(transaction: Transaction, executorUserId: string): Promise<string> {
  const rows = await transaction.$queryRaw<Array<{ user_id: string }>>`SELECT user_id FROM platform_owners WHERE singleton = TRUE FOR UPDATE`;
  if (rows.length !== 1) throw new Error("PLATFORM_OWNER_NOT_CONFIGURED");
  if (rows[0].user_id !== executorUserId) throw new Error("PAYOUT_EXECUTOR_NOT_CURRENT_OWNER");
  return rows[0].user_id;
}
async function lockBatch(transaction: Transaction, batchId: string): Promise<void> {
  const rows = await transaction.$queryRaw<Array<{ id: string }>>`SELECT id FROM reward_payout_batches WHERE id = ${batchId} FOR UPDATE`;
  if (rows.length !== 1) throw new Error("PAYOUT_BATCH_NOT_FOUND");
}
async function lockBatchItems(transaction: Transaction, batchId: string): Promise<void> {
  await transaction.$queryRaw<Array<{ id: string }>>`SELECT id FROM reward_payout_items WHERE batch_id = ${batchId} ORDER BY id FOR UPDATE`;
}
async function lockPointsWallets(transaction: Transaction, items: readonly PayoutIntentItem[]): Promise<void> {
  const scopes = items.filter((item) => item.assetType === "POINTS").map((item) => ({ userId: item.userId, communityId: item.communityId }))
    .filter((scope, index, all) => all.findIndex((c) => c.userId === scope.userId && c.communityId === scope.communityId) === index)
    .sort((l, r) => l.userId.localeCompare(r.userId) || l.communityId.localeCompare(r.communityId));
  for (const scope of scopes) {
    const rows = await transaction.$queryRaw<Array<{ id: string }>>`SELECT id FROM community_points_wallets WHERE user_id = ${scope.userId} AND community_id = ${scope.communityId} FOR UPDATE`;
    if (rows.length !== 1) throw new Error("POINTS_WALLET_SCOPE_MISMATCH");
  }
}
async function lockOperationScope(transaction: Transaction, executorUserId: string, operationId: string) {
  const snapshot = await transaction.rewardPayoutOperation.findUnique({ where: { id: operationId }, include: { batch: { include: { items: { orderBy: { id: "asc" } } } } } });
  if (!snapshot) throw new Error("PAYOUT_OPERATION_NOT_FOUND");
  const ownerUserId = await lockCurrentOwner(transaction, executorUserId);
  await lockBatch(transaction, snapshot.batchId);
  await lockBatchItems(transaction, snapshot.batchId);
  const operation = await transaction.rewardPayoutOperation.findUnique({ where: { id: operationId }, include: { batch: { include: { items: { orderBy: { id: "asc" } } } } } });
  if (!operation) throw new Error("PAYOUT_OPERATION_NOT_FOUND");
  const items = toIntentItems(operation.batch.items);
  await lockPointsWallets(transaction, items);
  return { ownerUserId, operation: operation as OperationWithRelations, items };
}
function assertExpectedBatchAndItemStatuses(kind: RewardPayoutKind, batchStatus: string, items: readonly OperationWithRelations["batch"]["items"][number][]): void {
  const expected = kind === "PAYOUT" ? "PROCESSING" : "PAID";
  if (batchStatus !== expected) throw new Error("PAYOUT_BATCH_STATUS_MISMATCH");
  if (items.some((item) => item.status !== expected)) throw new Error("PAYOUT_ITEM_STATUS_MISMATCH");
}
function assertNoTransferStateCanFail(state: ExternalTransferState): void {
  if (state !== "NOT_STARTED" && state !== "NO_TRANSFER_CONFIRMED" && state !== "NOT_REQUIRED") throw new Error("PAYOUT_EXTERNAL_TRANSFER_MAY_HAVE_OCCURRED");
}
async function createOperation(transaction: Transaction, input: { executorUserId: string; batchId: string; operationKind: RewardPayoutKind; idempotencyKey: string; reason: string; reversalOfOperationId: string | null; items: readonly PayoutIntentItem[]; currentOwnerUserId: string }): Promise<RewardPayoutOperation> {
  validatePayoutScope({ executorUserId: input.executorUserId, currentOwnerUserId: input.currentOwnerUserId, batchId: input.batchId, operationKind: input.operationKind, reversalOfOperationId: input.reversalOfOperationId, items: input.items });
  const intentFingerprint = createIntentFingerprint({ batchId: input.batchId, operationKind: input.operationKind, ownerUserId: input.currentOwnerUserId, reversalOfOperationId: input.reversalOfOperationId, items: input.items });
  const existing = await transaction.rewardPayoutOperation.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) {
    if (existing.intentFingerprint !== intentFingerprint || existing.batchId !== input.batchId || existing.kind !== input.operationKind) throw new Error("PAYOUT_IDEMPOTENCY_CONFLICT");
    return existing;
  }
  return transaction.rewardPayoutOperation.create({ data: { id: randomUUID(), batchId: input.batchId, kind: input.operationKind, status: "PROCESSING", idempotencyKey: input.idempotencyKey, intentFingerprint, reason: input.reason, actorUserId: input.executorUserId, externalTransferState: expectedInitialTransferState(input.items), reversalOfOperationId: input.reversalOfOperationId } });
}
async function updateTransferState(input: MarkPayoutExternalTransferInput, nextState: ExternalTransferState): Promise<RewardPayoutOperation> {
  return prisma.$transaction(async (transaction) => {
    const { operation } = await lockOperationScope(transaction, input.executorUserId, input.operationId);
    assertOperationProcessing(operation);
    validateExternalTransferTransition({ from: operation.externalTransferState, to: nextState });
    if (operation.externalTransferState === "NOT_REQUIRED") throw new Error("EXTERNAL_TRANSFER_NOT_REQUIRED");
    const updated = await transaction.rewardPayoutOperation.update({ where: { id: operation.id }, data: { externalTransferState: nextState } });
    await appendPayoutAuditLog(transaction, {
      actorUserId: input.executorUserId,
      action: nextState === "STARTED" ? "PAYOUT_EXTERNAL_TRANSFER_STARTED" : "PAYOUT_EXTERNAL_TRANSFER_UNKNOWN",
      targetType: "REWARD_PAYOUT_OPERATION",
      targetId: operation.id,
      outcome: "SUCCESS",
      metadata: {
        operationKind: operation.kind,
        previousTransferState: operation.externalTransferState,
        nextTransferState: nextState,
      },
    });
    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export async function beginPayoutOperation(input: BeginPayoutOperationInput): Promise<RewardPayoutOperation> {
  const executorUserId = requireText(input.executorUserId, "INVALID_PAYOUT_EXECUTOR");
  const batchId = requireText(input.batchId, "INVALID_PAYOUT_BATCH");
  const idempotencyKey = requireText(input.idempotencyKey, "INVALID_PAYOUT_IDEMPOTENCY_KEY");
  const reason = requireText(input.reason, "INVALID_PAYOUT_REASON");
  return prisma.$transaction(async (transaction) => {
    const ownerUserId = await lockCurrentOwner(transaction, executorUserId);
    await lockBatch(transaction, batchId);
    await lockBatchItems(transaction, batchId);
    const batch = await transaction.rewardPayoutBatch.findUnique({ where: { id: batchId }, include: { items: { orderBy: { id: "asc" } } } });
    if (!batch) throw new Error("PAYOUT_BATCH_NOT_FOUND");
    const items = toIntentItems(batch.items);
    const intentFingerprint = createIntentFingerprint({ batchId, operationKind: "PAYOUT", ownerUserId, reversalOfOperationId: null, items });
    const existing = await transaction.rewardPayoutOperation.findUnique({ where: { idempotencyKey } });
    if (existing) {
      if (
        existing.batchId !== batchId ||
        existing.kind !== "PAYOUT" ||
        existing.intentFingerprint !== intentFingerprint ||
        existing.actorUserId !== executorUserId
      ) {
        throw new Error("PAYOUT_IDEMPOTENCY_CONFLICT");
      }
      return existing;
    }
    if (batch.status !== "APPROVED") throw new Error("PAYOUT_BATCH_NOT_APPROVED");
    if (batch.items.length === 0 || batch.items.some((item) => item.status !== "APPROVED")) throw new Error("PAYOUT_ITEMS_NOT_APPROVED");
    await lockPointsWallets(transaction, items);
    const operation = await createOperation(transaction, { executorUserId, batchId, operationKind: "PAYOUT", idempotencyKey, reason, reversalOfOperationId: null, items, currentOwnerUserId: ownerUserId });
    if (operation.status !== "PROCESSING") return operation;
    await transaction.rewardPayoutBatch.update({ where: { id: batchId }, data: { status: "PROCESSING" } });
    await transaction.rewardPayoutItem.updateMany({ where: { batchId, status: "APPROVED" }, data: { status: "PROCESSING" } });
    await appendPayoutAuditLog(transaction, {
      actorUserId: ownerUserId,
      action: "PAYOUT_OPERATION_STARTED",
      targetType: "REWARD_PAYOUT_OPERATION",
      targetId: operation.id,
      outcome: "SUCCESS",
      metadata: {
        operationKind: "PAYOUT",
        nextStatus: "PROCESSING",
        itemCount: items.length,
      },
    });
    return operation;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export async function markPayoutExternalTransferStarted(input: MarkPayoutExternalTransferInput): Promise<RewardPayoutOperation> {
  return updateTransferState(input, "STARTED");
}
export async function markPayoutExternalTransferUnknown(input: MarkPayoutExternalTransferInput): Promise<RewardPayoutOperation> {
  return updateTransferState(input, "UNKNOWN");
}
export async function confirmNoPayoutTransfer(input: ConfirmNoPayoutTransferInput): Promise<RewardPayoutOperation> {
  const evidence = requireText(input.evidence, "NO_TRANSFER_EVIDENCE_REQUIRED");
  return prisma.$transaction(async (transaction) => {
    const { ownerUserId, operation } = await lockOperationScope(transaction, input.executorUserId, input.operationId);
    assertOperationProcessing(operation);
    validateExternalTransferTransition({ from: operation.externalTransferState, to: "NO_TRANSFER_CONFIRMED", noTransferEvidence: evidence, noTransferVerifiedById: ownerUserId, noTransferVerifiedAt: new Date() });
    const updated = await transaction.rewardPayoutOperation.update({ where: { id: operation.id }, data: { externalTransferState: "NO_TRANSFER_CONFIRMED", noTransferEvidence: evidence, noTransferVerifiedById: ownerUserId, noTransferVerifiedAt: new Date() } });
    await appendPayoutAuditLog(transaction, {
      actorUserId: ownerUserId,
      action: "PAYOUT_NO_TRANSFER_CONFIRMED",
      targetType: "REWARD_PAYOUT_OPERATION",
      targetId: operation.id,
      outcome: "SUCCESS",
      metadata: {
        operationKind: operation.kind,
        previousTransferState: operation.externalTransferState,
        nextTransferState: "NO_TRANSFER_CONFIRMED",
      },
    });
    return updated;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export async function failPayoutOperation(input: FailPayoutOperationInput): Promise<RewardPayoutOperation> {
  const failureReason = requireText(input.failureReason, "PAYOUT_FAILURE_REASON_REQUIRED");
  return prisma.$transaction(async (transaction) => {
    const { ownerUserId, operation } = await lockOperationScope(transaction, input.executorUserId, input.operationId);
    if (operation.status === "FAILED") return operation;
    assertOperationProcessing(operation);
    assertNoTransferStateCanFail(operation.externalTransferState);
    const previousStatus = operation.kind === "PAYOUT" ? "APPROVED" : "PAID";
    await transaction.rewardPayoutItem.updateMany({ where: { batchId: operation.batchId, status: "PROCESSING" }, data: { status: previousStatus, paidAt: operation.kind === "PAYOUT" ? null : undefined } });
    await transaction.rewardPayoutBatch.update({ where: { id: operation.batchId }, data: { status: previousStatus } });
    await transaction.$executeRaw`UPDATE reward_payout_operations SET status = 'FAILED', failure_reason = ${failureReason}, updated_at = NOW() WHERE id = ${operation.id} AND status = 'PROCESSING'`;
    const failed = await transaction.rewardPayoutOperation.findUnique({ where: { id: operation.id } });
    if (!failed || failed.status !== "FAILED") throw new Error("PAYOUT_FAILURE_UPDATE_FAILED");
    await appendPayoutAuditLog(transaction, {
      actorUserId: ownerUserId,
      action: "PAYOUT_OPERATION_FAILED",
      targetType: "REWARD_PAYOUT_OPERATION",
      targetId: operation.id,
      outcome: "FAILURE",
      metadata: {
        operationKind: operation.kind,
        previousStatus: "PROCESSING",
        nextStatus: "FAILED",
        failureCode: "OPERATION_FAILED",
      },
    });
    return failed;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export async function completePayoutOperation(input: CompletePayoutOperationInput): Promise<RewardPayoutOperation> {
  return prisma.$transaction(async (transaction) => {
    const { ownerUserId, operation, items } = await lockOperationScope(transaction, input.executorUserId, input.operationId);
    assertOperationProcessing(operation);
    const pointsOnly = isPointsOnly(items);
    if (pointsOnly) {
      if (operation.externalTransferState !== "NOT_REQUIRED") throw new Error("POINTS_PAYOUT_TRANSFER_STATE_MISMATCH");
    } else if (operation.externalTransferState !== "STARTED") {
      throw new Error("EXTERNAL_TRANSFER_NOT_STARTED");
    }
    assertExpectedBatchAndItemStatuses(operation.kind, operation.batch.status, operation.batch.items);
    validatePayoutProofScope({ operationId: operation.id, operationKind: operation.kind, platformOwnerUserId: ownerUserId, items, proofs: input.proofs });
    const proofs: PayoutProofFingerprintInput[] = input.proofs.map((proof) => ({ payoutItemId: proof.payoutItemId, proofKind: proof.proofKind, provider: proof.provider, assetType: proof.assetType, currencyCode: proof.currencyCode, gameCurrencyName: proof.gameCurrencyName, externalReference: proof.externalReference, evidenceReference: proof.evidenceReference, amount: proof.amount, verifiedByUserId: proof.verifiedByUserId }));
    if (pointsOnly && proofs.length > 0) throw new Error("POINTS_PAYOUT_CANNOT_HAVE_EXTERNAL_PROOF");
    const now = new Date();
    if (input.proofs.length > 0) {
      await transaction.rewardPayoutProof.createMany({ data: input.proofs.map((proof) => ({ id: proof.id, payoutItemId: proof.payoutItemId, operationId: operation.id, proofKind: proof.proofKind, provider: proof.provider, assetType: proof.assetType, currencyCode: proof.currencyCode, gameCurrencyName: proof.gameCurrencyName, externalReference: proof.externalReference, evidenceReference: proof.evidenceReference, amount: proof.amount, verifiedByUserId: ownerUserId, verifiedAt: proof.verifiedAt instanceof Date ? proof.verifiedAt : new Date(proof.verifiedAt) })) });
    }
    const ledgerEntries = [];
    for (const item of items) {
      const isReversal = operation.kind === "REVERSAL";
      const ledgerEntry = await appendRewardLedgerEntry(transaction, { ledgerEntryId: randomUUID(), idempotencyKey: `${operation.id}:${item.payoutItemId}:${operation.kind}`, userId: item.userId, communityId: item.communityId, assetType: item.assetType, amount: isReversal ? `-${item.amount}` : item.amount, reason: operation.reason, createdByUserId: ownerUserId, currencyCode: item.currencyCode, gameCurrencyName: item.gameCurrencyName, payoutOperationId: operation.id, rewardPayoutItemId: item.payoutItemId, payoutEntryKind: operation.kind });
      ledgerEntries.push({ ledgerEntryId: ledgerEntry.id, payoutItemId: item.payoutItemId, userId: item.userId, communityId: item.communityId, assetType: item.assetType, amount: ledgerEntry.amount.toString(), currencyCode: item.currencyCode, gameCurrencyName: item.gameCurrencyName, payoutEntryKind: operation.kind, operationId: operation.id, walletId: ledgerEntry.walletId });
    }
    validatePayoutLedgerCompatibility({ operationId: operation.id, operationKind: operation.kind, items, ledgerEntries });
    const finalFingerprint = createFinalFingerprint({ operationId: operation.id, operationKind: operation.kind, intentFingerprint: operation.intentFingerprint, completedByUserId: ownerUserId, externalTransferState: pointsOnly ? "NOT_REQUIRED" : "COMPLETED", proofs, ledgerEntries });
    const finalTransferState = pointsOnly ? "NOT_REQUIRED" : "COMPLETED";
    if (!pointsOnly) validateExternalTransferTransition({ from: operation.externalTransferState, to: "COMPLETED" });
    const nextStatus = operation.kind === "PAYOUT" ? "PAID" : "APPROVED";
    await transaction.rewardPayoutItem.updateMany({ where: { batchId: operation.batchId, status: operation.kind === "PAYOUT" ? "PROCESSING" : "PAID" }, data: { status: nextStatus, paidAt: operation.kind === "PAYOUT" ? now : null } });
    await transaction.rewardPayoutBatch.update({ where: { id: operation.batchId }, data: { status: nextStatus } });
    const completed = await transaction.rewardPayoutOperation.update({ where: { id: operation.id }, data: { status: "COMPLETED", externalTransferState: finalTransferState, completedByUserId: ownerUserId, completedAt: now, finalFingerprint } });
    await appendPayoutAuditLog(transaction, {
      actorUserId: ownerUserId,
      action: "PAYOUT_OPERATION_COMPLETED",
      targetType: "REWARD_PAYOUT_OPERATION",
      targetId: operation.id,
      outcome: "SUCCESS",
      metadata: {
        operationKind: operation.kind,
        nextStatus: "COMPLETED",
        proofCount: input.proofs.length,
      },
    });
    return completed;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
export async function beginPayoutReversal(input: BeginPayoutReversalInput): Promise<RewardPayoutOperation> {
  const executorUserId = requireText(input.executorUserId, "INVALID_PAYOUT_EXECUTOR");
  const originalOperationId = requireText(input.originalOperationId, "INVALID_ORIGINAL_OPERATION_ID");
  const idempotencyKey = requireText(input.idempotencyKey, "INVALID_PAYOUT_IDEMPOTENCY_KEY");
  const reason = requireText(input.reason, "INVALID_PAYOUT_REASON");
  return prisma.$transaction(async (transaction) => {
    const ownerUserId = await lockCurrentOwner(transaction, executorUserId);
    const snapshot = await transaction.rewardPayoutOperation.findUnique({ where: { id: originalOperationId }, include: { batch: { include: { items: { orderBy: { id: "asc" } } } } } });
    if (!snapshot) throw new Error("ORIGINAL_PAYOUT_OPERATION_NOT_FOUND");
    await lockBatch(transaction, snapshot.batchId);
    await lockBatchItems(transaction, snapshot.batchId);
    const original = await transaction.rewardPayoutOperation.findUnique({ where: { id: originalOperationId }, include: { batch: { include: { items: { orderBy: { id: "asc" } } } } } });
    if (!original) throw new Error("ORIGINAL_PAYOUT_OPERATION_NOT_FOUND");
    if (original.kind !== "PAYOUT" || original.status !== "COMPLETED") throw new Error("REVERSAL_SOURCE_NOT_COMPLETED");
    const items = toIntentItems(original.batch.items);
    const intentFingerprint = createIntentFingerprint({ batchId: original.batchId, operationKind: "REVERSAL", ownerUserId, reversalOfOperationId: original.id, items });
    const existing = await transaction.rewardPayoutOperation.findUnique({ where: { idempotencyKey } });
    if (existing) {
      if (
        existing.kind !== "REVERSAL" ||
        existing.reversalOfOperationId !== original.id ||
        existing.intentFingerprint !== intentFingerprint ||
        existing.actorUserId !== executorUserId
      ) {
        throw new Error("PAYOUT_IDEMPOTENCY_CONFLICT");
      }
      return existing;
    }
    const existingReversal = await transaction.rewardPayoutOperation.findFirst({ where: { reversalOfOperationId: original.id, kind: "REVERSAL", status: { notIn: ["FAILED", "CANCELLED"] } } });
    if (existingReversal) throw new Error("ACTIVE_REVERSAL_ALREADY_EXISTS");
    validateReversalScope({ operationKind: "REVERSAL", originalOperationId: original.id, originalOperationKind: original.kind, originalOperationStatus: original.status, originalItems: items, reversalItems: items });
    await lockPointsWallets(transaction, items);
    const reversal = await createOperation(transaction, { executorUserId, batchId: original.batchId, operationKind: "REVERSAL", idempotencyKey, reason, reversalOfOperationId: original.id, items, currentOwnerUserId: ownerUserId });
    await appendPayoutAuditLog(transaction, {
      actorUserId: ownerUserId,
      action: "PAYOUT_REVERSAL_STARTED",
      targetType: "REWARD_PAYOUT_OPERATION",
      targetId: reversal.id,
      outcome: "SUCCESS",
      metadata: {
        operationKind: "REVERSAL",
        nextStatus: "PROCESSING",
      },
    });
    return reversal;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}


export async function cancelPayoutOperation(input: { executorUserId: string; operationId: string; cancellationReason: string }): Promise<RewardPayoutOperation> {
  const cancellationReason = requireText(input.cancellationReason, "PAYOUT_CANCELLATION_REASON_REQUIRED");
  return prisma.$transaction(async (transaction) => {
    const { ownerUserId, operation: scopedOperation } = await lockOperationScope(transaction, input.executorUserId, input.operationId);
    await transaction.$queryRaw<Array<{ id: string }>>`SELECT id FROM reward_payout_operations WHERE id = ${scopedOperation.id} FOR UPDATE`;
    const operation = await transaction.rewardPayoutOperation.findUnique({ where: { id: scopedOperation.id }, include: { batch: { include: { items: { orderBy: { id: "asc" } } } } } });
    if (!operation) throw new Error("PAYOUT_OPERATION_NOT_FOUND");
    if (operation.status === "CANCELLED") return operation;
    if (operation.kind !== "PAYOUT") throw new Error("PAYOUT_CANCELLATION_KIND_NOT_SUPPORTED");
    assertExpectedBatchAndItemStatuses(operation.kind, operation.batch.status, operation.batch.items);
    validatePayoutCancellationTransition({ from: operation.status, to: "CANCELLED", externalTransferState: operation.externalTransferState });
    const now = new Date();
    await transaction.rewardPayoutItem.updateMany({ where: { batchId: operation.batchId, status: "PROCESSING" }, data: { status: "APPROVED", paidAt: null } });
    await transaction.rewardPayoutBatch.update({ where: { id: operation.batchId }, data: { status: "APPROVED" } });
    const cancelled = await transaction.rewardPayoutOperation.update({ where: { id: operation.id }, data: { status: "CANCELLED", cancelledAt: now, cancelledByUserId: ownerUserId, cancellationReason } });
    await appendPayoutAuditLog(transaction, {
      actorUserId: ownerUserId,
      action: "PAYOUT_OPERATION_CANCELLED",
      targetType: "REWARD_PAYOUT_OPERATION",
      targetId: operation.id,
      outcome: "SUCCESS",
      metadata: {
        operationKind: "PAYOUT",
        previousStatus: "PROCESSING",
        nextStatus: "CANCELLED",
      },
    });
    return cancelled;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
