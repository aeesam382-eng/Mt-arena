export type RewardAssetType = "POINTS" | "CASH" | "GAME_CURRENCY";

export type RewardLedgerInput = {
  idempotencyKey: string;
  userId: string;
  communityId: string;
  assetType: RewardAssetType;
  amount: number;
  reason: string;
  createdByUserId: string;
  currencyCode?: string | null;
  gameCurrencyName?: string | null;
  tournamentId?: string | null;
  correctionOfId?: string | null;
};

export function validateRewardLedgerInput(input: RewardLedgerInput): void {
  if (!input.idempotencyKey.trim() || !input.userId.trim() || !input.communityId.trim() || !input.reason.trim() || !input.createdByUserId.trim()) {
    throw new Error("INVALID_REWARD_LEDGER_ENTRY");
  }
  if (!Number.isFinite(input.amount) || input.amount === 0) throw new Error("INVALID_REWARD_AMOUNT");
  if (input.assetType === "POINTS" && (input.currencyCode || input.gameCurrencyName)) throw new Error("POINTS_MUST_BE_SEPARATE_ASSET");
  if (input.assetType === "CASH" && (!input.currencyCode || input.gameCurrencyName)) throw new Error("CASH_REQUIRES_CURRENCY_CODE");
  if (input.assetType === "GAME_CURRENCY" && (!input.gameCurrencyName || input.currencyCode)) throw new Error("GAME_CURRENCY_REQUIRES_GAME_CURRENCY_NAME");
}

export function createCorrectionEntry(original: RewardLedgerInput, correction: {
  idempotencyKey: string;
  createdByUserId: string;
  reason: string;
}): RewardLedgerInput {
  validateRewardLedgerInput(original);
  const result: RewardLedgerInput = {
    ...original,
    idempotencyKey: correction.idempotencyKey,
    createdByUserId: correction.createdByUserId,
    reason: correction.reason,
    amount: -original.amount,
    correctionOfId: original.idempotencyKey,
  };
  validateRewardLedgerInput(result);
  return result;
}

export function assertOwnerPayoutApproval(userId: string, configuredOwnerId = process.env.MT_ARENA_OWNER_USER_ID): void {
  if (!configuredOwnerId || !userId || userId !== configuredOwnerId) throw new Error("OWNER_APPROVAL_REQUIRED");
}
