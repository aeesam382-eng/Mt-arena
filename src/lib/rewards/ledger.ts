import { createHash, randomUUID } from "node:crypto";
import type { Prisma, RewardLedger } from "@prisma/client";

export type RewardAssetType = "POINTS" | "CASH" | "GAME_CURRENCY";
export type RewardPayoutEntryKind = "PAYOUT" | "REVERSAL";

export type RewardLedgerInput = {
  idempotencyKey: string;
  ledgerEntryId?: string;
  userId: string;
  communityId: string;
  assetType: RewardAssetType;
  amount: number | string;
  reason: string;
  createdByUserId: string;
  currencyCode?: string | null;
  gameCurrencyName?: string | null;
  tournamentId?: string | null;
  correctionOfId?: string | null;
  walletId?: string | null;
  payoutOperationId?: string | null;
  rewardPayoutItemId?: string | null;
  payoutEntryKind?: RewardPayoutEntryKind | null;
};

const DECIMAL_SCALE = 10_000n;
const MAX_REWARD_AMOUNT_UNITS = 999_999_999_999_999_999n;
const DECIMAL_PATTERN = /^(-?)(\d+)(?:\.(\d{1,4}))?$/;

function decimalToUnits(value: number | string): bigint {
  const source = String(value).trim();
  const match = DECIMAL_PATTERN.exec(source);
  if (!match) throw new Error("INVALID_REWARD_AMOUNT");

  const integer = match[2].replace(/^0+(?=\d)/, "");
  const fraction = (match[3] ?? "").padEnd(4, "0");
  const units = BigInt(integer) * DECIMAL_SCALE + BigInt(fraction || "0");
  return match[1] === "-" ? -units : units;
}

function derivePointsWalletId(userId: string, communityId: string): string {
  const digest = createHash("md5").update(`${userId}:${communityId}`).digest("hex");
  return `cpw_${digest}`;
}

function resolvePointsWalletId(input: Pick<RewardLedgerInput, "userId" | "communityId" | "walletId">): string {
  const expectedWalletId = derivePointsWalletId(input.userId, input.communityId);
  if (input.walletId != null && input.walletId !== expectedWalletId) {
    throw new Error("POINTS_WALLET_SCOPE_MISMATCH");
  }
  return expectedWalletId;
}

function requireText(value: string | null | undefined, code: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(code);
  }
}

/** Validates the append-only ledger row before any database operation. */
export function validateRewardLedgerInput(input: RewardLedgerInput): void {
  requireText(input.idempotencyKey, "INVALID_REWARD_LEDGER_ENTRY");
  requireText(input.userId, "INVALID_REWARD_USER");
  requireText(input.communityId, "INVALID_REWARD_COMMUNITY");
  requireText(input.reason, "INVALID_REWARD_REASON");
  requireText(input.createdByUserId, "INVALID_REWARD_ACTOR");

  const amount = decimalToUnits(input.amount);
  if (amount === 0n) throw new Error("INVALID_REWARD_AMOUNT");
  if (amount > MAX_REWARD_AMOUNT_UNITS || amount < -MAX_REWARD_AMOUNT_UNITS) {
    throw new Error("REWARD_AMOUNT_OUT_OF_RANGE");
  }

  if (input.assetType === "POINTS") {
    if (input.currencyCode != null || input.gameCurrencyName != null) {
      throw new Error("POINTS_MUST_BE_SEPARATE_ASSET");
    }
    resolvePointsWalletId(input);
  } else if (input.assetType === "CASH") {
    if (
      typeof input.currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(input.currencyCode) ||
      input.gameCurrencyName != null
    ) {
      throw new Error("CASH_REQUIRES_CURRENCY_CODE");
    }
    if (input.walletId != null) throw new Error("NON_POINTS_CANNOT_USE_POINTS_WALLET");
  } else if (input.assetType === "GAME_CURRENCY") {
    requireText(input.gameCurrencyName, "GAME_CURRENCY_REQUIRES_NAME");
    if (input.currencyCode != null) throw new Error("GAME_CURRENCY_CANNOT_USE_CURRENCY_CODE");
    if (input.walletId != null) throw new Error("NON_POINTS_CANNOT_USE_POINTS_WALLET");
  } else {
    throw new Error("INVALID_REWARD_ASSET_TYPE");
  }

  const payoutFieldsPresent =
    input.payoutOperationId != null ||
    input.rewardPayoutItemId != null ||
    input.payoutEntryKind != null;

  if (payoutFieldsPresent) {
    requireText(input.payoutOperationId, "PAYOUT_OPERATION_REQUIRED");
    requireText(input.rewardPayoutItemId, "PAYOUT_ITEM_REQUIRED");
    if (input.correctionOfId != null) {
      throw new Error("PAYOUT_CORRECTION_FORBIDDEN_USE_REVERSAL");
    }
    if (input.payoutEntryKind === "PAYOUT" && amount <= 0n) {
      throw new Error("PAYOUT_LEDGER_AMOUNT_MUST_BE_POSITIVE");
    }
    if (input.payoutEntryKind === "REVERSAL" && amount >= 0n) {
      throw new Error("REVERSAL_LEDGER_AMOUNT_MUST_BE_NEGATIVE");
    }
    if (input.payoutEntryKind !== "PAYOUT" && input.payoutEntryKind !== "REVERSAL") {
      throw new Error("INVALID_PAYOUT_ENTRY_KIND");
    }
  }
}

/**
 * Appends one ledger row. POINTS writes lock the matching wallet row before
 * reading its ledger balance; every points writer must use this function and
 * the same wallet-row lock to prevent concurrent debits from overspending.
 * The caller owns the surrounding transaction and its isolation level.
 */
export async function appendRewardLedgerEntry(
  transaction: Prisma.TransactionClient,
  input: RewardLedgerInput,
): Promise<RewardLedger> {
  const entry: RewardLedgerInput = {
    ...input,
    walletId: input.assetType === "POINTS" ? resolvePointsWalletId(input) : input.walletId,
  };
  validateRewardLedgerInput(entry);

  if (entry.assetType === "POINTS") {
    const walletId = entry.walletId!;
    const wallets = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT id
      FROM community_points_wallets
      WHERE id = ${walletId}
        AND user_id = ${entry.userId}
        AND community_id = ${entry.communityId}
      FOR UPDATE
    `;

    if (wallets.length !== 1) throw new Error("POINTS_WALLET_SCOPE_MISMATCH");

    const balances = await transaction.$queryRaw<Array<{ balance: string }>>`
      SELECT COALESCE(SUM(amount), 0)::text AS balance
      FROM reward_ledger
      WHERE wallet_id = ${walletId}
    `;
    const currentBalance = decimalToUnits(balances[0]?.balance ?? "0");
    const nextBalance = currentBalance + decimalToUnits(entry.amount);
    if (nextBalance < 0n) throw new Error("INSUFFICIENT_POINTS_BALANCE");
  }

  return transaction.rewardLedger.create({
    data: {
      id: entry.ledgerEntryId ?? randomUUID(),
      idempotencyKey: entry.idempotencyKey,
      userId: entry.userId,
      communityId: entry.communityId,
      assetType: entry.assetType,
      amount: entry.amount,
      reason: entry.reason,
      createdByUserId: entry.createdByUserId,
      currencyCode: entry.currencyCode ?? null,
      gameCurrencyName: entry.gameCurrencyName ?? null,
      tournamentId: entry.tournamentId ?? null,
      correctionOfId: entry.correctionOfId ?? null,
      walletId: entry.walletId ?? null,
      payoutOperationId: entry.payoutOperationId ?? null,
      rewardPayoutItemId: entry.rewardPayoutItemId ?? null,
      payoutEntryKind: entry.payoutEntryKind ?? null,
    },
  });
}

/**
 * Corrections remain available for ordinary ledger entries only. Payout
 * entries must be reversed through the payout-operation workflow so external
 * refunds, proofs, and the complete item set remain auditable.
 */
export function createCorrectionEntry(
  original: RewardLedgerInput,
  correction: {
    idempotencyKey: string;
    createdByUserId: string;
    reason: string;
  },
): RewardLedgerInput {
  if (
    original.payoutOperationId != null ||
    original.rewardPayoutItemId != null ||
    original.payoutEntryKind != null
  ) {
    throw new Error("PAYOUT_CORRECTION_FORBIDDEN_USE_REVERSAL");
  }

  validateRewardLedgerInput(original);

  const correctionUnits = -decimalToUnits(original.amount);
  const absoluteUnits = correctionUnits < 0n ? -correctionUnits : correctionUnits;
  const sign = correctionUnits < 0n ? "-" : "";
  const correctionAmount =
    sign +
    (absoluteUnits / DECIMAL_SCALE).toString() +
    "." +
    (absoluteUnits % DECIMAL_SCALE).toString().padStart(4, "0");
  const result: RewardLedgerInput = {
    ...original,
    ledgerEntryId: undefined,
    idempotencyKey: correction.idempotencyKey,
    createdByUserId: correction.createdByUserId,
    reason: correction.reason,
    amount: typeof original.amount === "number" ? Number(correctionAmount) : correctionAmount,
    correctionOfId: original.ledgerEntryId ?? original.idempotencyKey,
    walletId: original.assetType === "POINTS" ? resolvePointsWalletId(original) : original.walletId,
    payoutOperationId: null,
    rewardPayoutItemId: null,
    payoutEntryKind: null,
  };
  validateRewardLedgerInput(result);
  return result;
}
