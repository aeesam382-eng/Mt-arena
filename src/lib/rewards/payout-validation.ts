import type {
  PayoutIntentItem,
  PayoutProofFingerprintInput,
  PayoutLedgerFingerprintInput,
  RewardPayoutKind,
} from "./fingerprints";

export type ExternalTransferState =
  | "NOT_REQUIRED"
  | "NOT_STARTED"
  | "STARTED"
  | "UNKNOWN"
  | "NO_TRANSFER_CONFIRMED"
  | "COMPLETED";

export type OriginalPayoutOperationStatus =
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type PayoutScopeInput = {
  executorUserId: string;
  currentOwnerUserId: string;
  batchId: string;
  operationKind: RewardPayoutKind;
  reversalOfOperationId: string | null;
  items: readonly PayoutIntentItem[];
};

export type PayoutProofInput = PayoutProofFingerprintInput & {
  id: string;
  operationId: string;
  verifiedAt: Date | string;
};

export type PayoutProofScopeInput = {
  operationId: string;
  operationKind: RewardPayoutKind;
  platformOwnerUserId: string;
  items: readonly PayoutIntentItem[];
  proofs: readonly PayoutProofInput[];
};

export type ExternalTransferTransitionInput = {
  from: ExternalTransferState;
  to: ExternalTransferState;
  noTransferEvidence?: string | null;
  noTransferVerifiedById?: string | null;
  noTransferVerifiedAt?: Date | string | null;
};

export type PayoutCancellationTransitionInput = {
  from: OriginalPayoutOperationStatus;
  to: OriginalPayoutOperationStatus;
  externalTransferState: ExternalTransferState;
};

export type ReversalScopeInput = {
  operationKind: RewardPayoutKind;
  originalOperationId: string;
  originalOperationKind: RewardPayoutKind;
  originalOperationStatus: OriginalPayoutOperationStatus;
  originalItems: readonly PayoutIntentItem[];
  reversalItems: readonly PayoutIntentItem[];
};

export type PayoutLedgerEntryInput = Omit<
  PayoutLedgerFingerprintInput,
  "ledgerEntryId"
> & {
  ledgerEntryId: string;
  operationId: string;
  walletId: string | null;
};

export type PayoutLedgerCompatibilityInput = {
  operationId: string;
  operationKind: RewardPayoutKind;
  items: readonly PayoutIntentItem[];
  ledgerEntries: readonly PayoutLedgerEntryInput[];
};

function requireText(value: string | null | undefined, code: string): void {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(code);
  }
}

function decimalParts(value: string | number): {
  negative: boolean;
  zero: boolean;
  fractionDigits: number;
  normalized: string;
} {
  const source = String(value).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(source);
  if (!match) throw new Error("INVALID_PAYOUT_AMOUNT");

  const integer = match[2].replace(/^0+(?=\d)/, "");
  const fraction = (match[3] ?? "").replace(/0+$/, "");
  const zero = integer === "0" && fraction.length === 0;
  return {
    negative: match[1] === "-" && !zero,
    zero,
    fractionDigits: fraction.length,
    normalized: (match[1] === "-" && !zero ? "-" : "") +
      integer +
      (fraction ? "." + fraction : ""),
  };
}

function compareAbsoluteAmounts(
  left: string | number,
  right: string | number,
): boolean {
  const a = decimalParts(left).normalized.replace(/^-/, "");
  const b = decimalParts(right).normalized.replace(/^-/, "");
  return a === b;
}

function validatePositiveAmount(value: string | number): void {
  const amount = decimalParts(value);
  if (amount.negative || amount.zero || amount.fractionDigits > 4) {
    throw new Error("INVALID_PAYOUT_AMOUNT");
  }
}

function validateAssetFields(item: PayoutIntentItem): void {
  if (item.assetType === "POINTS") {
    if (item.currencyCode !== null || item.gameCurrencyName !== null) {
      throw new Error("INVALID_POINTS_CURRENCY_FIELDS");
    }
    return;
  }

  if (item.assetType === "CASH") {
    if (
      typeof item.currencyCode !== "string" ||
      !/^[A-Z]{3}$/.test(item.currencyCode) ||
      item.gameCurrencyName !== null
    ) {
      throw new Error("INVALID_CASH_CURRENCY_FIELDS");
    }
    return;
  }

  if (item.assetType === "GAME_CURRENCY") {
    if (
      item.currencyCode !== null ||
      typeof item.gameCurrencyName !== "string" ||
      item.gameCurrencyName.trim().length === 0
    ) {
      throw new Error("INVALID_GAME_CURRENCY_FIELDS");
    }
    return;
  }

  throw new Error("INVALID_PAYOUT_ASSET_TYPE");
}

function sameAssetScope(
  left: PayoutIntentItem,
  right: PayoutIntentItem,
): boolean {
  return (
    left.assetType === right.assetType &&
    left.currencyCode === right.currencyCode &&
    left.gameCurrencyName === right.gameCurrencyName
  );
}

/**
 * Validates only the payout operation's immutable item scope.
 * Batch and payout-item workflow statuses are deliberately out of scope.
 */
export function validatePayoutScope(input: PayoutScopeInput): void {
  requireText(input.executorUserId, "INVALID_PAYOUT_EXECUTOR");
  requireText(input.currentOwnerUserId, "INVALID_CURRENT_PLATFORM_OWNER");
  requireText(input.batchId, "INVALID_PAYOUT_BATCH");
  if (input.executorUserId !== input.currentOwnerUserId) {
    throw new Error("PAYOUT_EXECUTOR_NOT_CURRENT_OWNER");
  }
  if (input.items.length === 0) {
    throw new Error("EMPTY_PAYOUT_ITEMS");
  }

  if (input.operationKind === "PAYOUT") {
    if (input.reversalOfOperationId !== null) {
      throw new Error("PAYOUT_CANNOT_REFERENCE_REVERSAL");
    }
  } else if (input.operationKind === "REVERSAL") {
    requireText(input.reversalOfOperationId, "REVERSAL_REFERENCE_REQUIRED");
  } else {
    throw new Error("INVALID_PAYOUT_OPERATION_KIND");
  }

  const seen = new Set<string>();
  const first = input.items[0];

  for (const item of input.items) {
    requireText(item.payoutItemId, "INVALID_PAYOUT_ITEM_ID");
    requireText(item.userId, "INVALID_PAYOUT_RECIPIENT");
    requireText(item.communityId, "INVALID_PAYOUT_COMMUNITY");
    if (seen.has(item.payoutItemId)) {
      throw new Error("DUPLICATE_PAYOUT_ITEM");
    }
    seen.add(item.payoutItemId);
    validatePositiveAmount(item.amount);
    validateAssetFields(item);
    if (!sameAssetScope(first, item)) {
      throw new Error("MIXED_PAYOUT_ASSET_SCOPE");
    }
  }
}

function proofKey(payoutItemId: string, proofKind: string): string {
  return payoutItemId + "\u0000" + proofKind;
}

/** Validates proof ownership, scope, completeness, and the schema's unique key. */
export function validatePayoutProofScope(input: PayoutProofScopeInput): void {
  requireText(input.operationId, "INVALID_PAYOUT_OPERATION_ID");
  requireText(input.platformOwnerUserId, "INVALID_PLATFORM_OWNER");
  if (input.items.length === 0) throw new Error("EMPTY_PAYOUT_ITEMS");

  const items = new Map(input.items.map((item) => [item.payoutItemId, item]));
  if (items.size !== input.items.length) {
    throw new Error("DUPLICATE_PAYOUT_ITEM");
  }

  const seen = new Set<string>();
  const proofKindsByItem = new Map<string, Set<string>>();

  for (const proof of input.proofs) {
    requireText(proof.id, "INVALID_PAYOUT_PROOF_ID");
    requireText(proof.payoutItemId, "INVALID_PAYOUT_PROOF_ITEM");
    requireText(proof.operationId, "INVALID_PAYOUT_PROOF_OPERATION");
    requireText(proof.provider, "INVALID_PAYOUT_PROOF_PROVIDER");
    requireText(proof.externalReference, "INVALID_PAYOUT_PROOF_EXTERNAL_REFERENCE");
    requireText(proof.evidenceReference, "INVALID_PAYOUT_PROOF_EVIDENCE");
    requireText(proof.verifiedByUserId, "INVALID_PAYOUT_PROOF_VERIFIER");

    if (proof.operationId !== input.operationId) {
      throw new Error("PAYOUT_PROOF_OPERATION_MISMATCH");
    }
    if (proof.verifiedByUserId !== input.platformOwnerUserId) {
      throw new Error("PAYOUT_PROOF_NOT_VERIFIED_BY_PLATFORM_OWNER");
    }
    if (!(proof.verifiedAt instanceof Date) && typeof proof.verifiedAt !== "string") {
      throw new Error("INVALID_PAYOUT_PROOF_VERIFIED_AT");
    }
    if (
      proof.verifiedAt instanceof Date
        ? Number.isNaN(proof.verifiedAt.getTime())
        : Number.isNaN(Date.parse(proof.verifiedAt))
    ) {
      throw new Error("INVALID_PAYOUT_PROOF_VERIFIED_AT");
    }

    const item = items.get(proof.payoutItemId);
    if (!item) throw new Error("PAYOUT_PROOF_ITEM_OUTSIDE_OPERATION");
    if (
      proof.proofKind !== "PAYOUT" &&
      proof.proofKind !== "REFUND"
    ) {
      throw new Error("INVALID_PAYOUT_PROOF_KIND");
    }
    if (
      (input.operationKind === "PAYOUT" && proof.proofKind !== "PAYOUT") ||
      (input.operationKind === "REVERSAL" && proof.proofKind !== "REFUND")
    ) {
      throw new Error("PAYOUT_PROOF_KIND_MISMATCH");
    }
    if (
      proof.assetType !== item.assetType ||
      proof.currencyCode !== item.currencyCode ||
      proof.gameCurrencyName !== item.gameCurrencyName ||
      !compareAbsoluteAmounts(proof.amount, item.amount)
    ) {
      throw new Error("PAYOUT_PROOF_SCOPE_MISMATCH");
    }
    validatePositiveAmount(proof.amount);

    const key = proofKey(proof.payoutItemId, proof.proofKind);
    if (seen.has(key)) throw new Error("DUPLICATE_PAYOUT_PROOF");
    seen.add(key);

    const kinds = proofKindsByItem.get(proof.payoutItemId) ?? new Set<string>();
    kinds.add(proof.proofKind);
    proofKindsByItem.set(proof.payoutItemId, kinds);
  }

  for (const item of input.items) {
    if (item.assetType === "POINTS") continue;
    const requiredKind = input.operationKind === "PAYOUT" ? "PAYOUT" : "REFUND";
    if (!proofKindsByItem.get(item.payoutItemId)?.has(requiredKind)) {
      throw new Error("MISSING_REQUIRED_PAYOUT_PROOF");
    }
  }
}

const EXTERNAL_TRANSFER_TRANSITIONS: Readonly<
  Record<ExternalTransferState, readonly ExternalTransferState[]>
> = {
  NOT_STARTED: ["STARTED", "NO_TRANSFER_CONFIRMED"],
  STARTED: ["UNKNOWN", "COMPLETED"],
  UNKNOWN: ["COMPLETED", "NO_TRANSFER_CONFIRMED"],
  NOT_REQUIRED: [],
  NO_TRANSFER_CONFIRMED: [],
  COMPLETED: [],
};

/** Same-state updates are allowed; all other transitions follow the exact matrix. */
export function validateExternalTransferTransition(
  input: ExternalTransferTransitionInput,
): void {
  const validStates: readonly string[] = [
    "NOT_REQUIRED",
    "NOT_STARTED",
    "STARTED",
    "UNKNOWN",
    "NO_TRANSFER_CONFIRMED",
    "COMPLETED",
  ];
  if (!validStates.includes(input.from) || !validStates.includes(input.to)) {
    throw new Error("INVALID_EXTERNAL_TRANSFER_STATE");
  }
  if (
    input.from !== input.to &&
    !EXTERNAL_TRANSFER_TRANSITIONS[input.from].includes(input.to)
  ) {
    throw new Error("INVALID_EXTERNAL_TRANSFER_TRANSITION");
  }

  if (input.to === "NO_TRANSFER_CONFIRMED") {
    requireText(input.noTransferEvidence, "NO_TRANSFER_EVIDENCE_REQUIRED");
    requireText(input.noTransferVerifiedById, "NO_TRANSFER_VERIFIER_REQUIRED");
    if (!input.noTransferVerifiedAt) {
      throw new Error("NO_TRANSFER_VERIFIED_AT_REQUIRED");
    }
    const timestamp = input.noTransferVerifiedAt;
    if (
      timestamp instanceof Date
        ? Number.isNaN(timestamp.getTime())
        : Number.isNaN(Date.parse(timestamp))
    ) {
      throw new Error("INVALID_NO_TRANSFER_VERIFIED_AT");
    }
  }
}

/**
 * Allows cancellation only before an external transfer may have occurred.
 * This transition is independent of the existing external-transfer matrix.
 */
export function validatePayoutCancellationTransition(
  input: PayoutCancellationTransitionInput,
): void {
  if (input.from !== "PROCESSING") {
    throw new Error("PAYOUT_CANCELLATION_SOURCE_NOT_PROCESSING");
  }
  if (input.to !== "CANCELLED") {
    throw new Error("PAYOUT_CANCELLATION_TARGET_NOT_CANCELLED");
  }

  const validStates: readonly string[] = [
    "NOT_REQUIRED",
    "NOT_STARTED",
    "STARTED",
    "UNKNOWN",
    "NO_TRANSFER_CONFIRMED",
    "COMPLETED",
  ];
  if (!validStates.includes(input.externalTransferState)) {
    throw new Error("PAYOUT_CANCELLATION_INVALID_EXTERNAL_TRANSFER_STATE");
  }
  if (
    input.externalTransferState === "STARTED" ||
    input.externalTransferState === "UNKNOWN" ||
    input.externalTransferState === "COMPLETED"
  ) {
    throw new Error("PAYOUT_CANCELLATION_EXTERNAL_TRANSFER_MAY_HAVE_OCCURRED");
  }
}

/** A reversal must exactly reproduce the completed PAYOUT's item scope. */
export function validateReversalScope(input: ReversalScopeInput): void {
  requireText(input.originalOperationId, "INVALID_ORIGINAL_OPERATION_ID");
  if (input.operationKind !== "REVERSAL") {
    throw new Error("REVERSAL_OPERATION_REQUIRED");
  }
  if (input.originalOperationKind !== "PAYOUT") {
    throw new Error("REVERSAL_SOURCE_MUST_BE_PAYOUT");
  }
  const allowedStatuses: readonly OriginalPayoutOperationStatus[] = [
    "PROCESSING",
    "COMPLETED",
    "FAILED",
    "CANCELLED",
  ];
  if (!allowedStatuses.includes(input.originalOperationStatus)) {
    throw new Error("INVALID_ORIGINAL_PAYOUT_OPERATION_STATUS");
  }
  if (input.originalOperationStatus !== "COMPLETED") {
    throw new Error("REVERSAL_SOURCE_NOT_COMPLETED");
  }
  if (
    input.originalItems.length === 0 ||
    input.reversalItems.length === 0 ||
    input.originalItems.length !== input.reversalItems.length
  ) {
    throw new Error("REVERSAL_MUST_EXACTLY_COVER_ORIGINAL_PAYOUT");
  }

  const originalById = new Map(
    input.originalItems.map((item) => [item.payoutItemId, item]),
  );
  if (originalById.size !== input.originalItems.length) {
    throw new Error("DUPLICATE_ORIGINAL_PAYOUT_ITEM");
  }

  const reversalIds = new Set<string>();
  for (const reversalItem of input.reversalItems) {
    if (reversalIds.has(reversalItem.payoutItemId)) {
      throw new Error("DUPLICATE_REVERSAL_ITEM");
    }
    reversalIds.add(reversalItem.payoutItemId);

    const original = originalById.get(reversalItem.payoutItemId);
    if (
      !original ||
      original.userId !== reversalItem.userId ||
      original.communityId !== reversalItem.communityId ||
      !sameAssetScope(original, reversalItem) ||
      !compareAbsoluteAmounts(original.amount, reversalItem.amount)
    ) {
      throw new Error("REVERSAL_ITEM_SCOPE_MISMATCH");
    }
  }
}

/** Every ledger row must belong to this operation and match exactly one item. */
export function validatePayoutLedgerCompatibility(
  input: PayoutLedgerCompatibilityInput,
): void {
  requireText(input.operationId, "INVALID_PAYOUT_OPERATION_ID");
  if (input.items.length === 0) throw new Error("EMPTY_PAYOUT_ITEMS");
  if (input.ledgerEntries.length !== input.items.length) {
    throw new Error("PAYOUT_LEDGER_ENTRY_COUNT_MISMATCH");
  }

  const items = new Map(input.items.map((item) => [item.payoutItemId, item]));
  if (items.size !== input.items.length) {
    throw new Error("DUPLICATE_PAYOUT_ITEM");
  }

  const matchedItems = new Set<string>();
  const ledgerIds = new Set<string>();

  for (const entry of input.ledgerEntries) {
    requireText(entry.ledgerEntryId, "INVALID_PAYOUT_LEDGER_ENTRY_ID");
    requireText(entry.operationId, "INVALID_PAYOUT_LEDGER_OPERATION_ID");
    if (entry.operationId !== input.operationId) {
      throw new Error("PAYOUT_LEDGER_OPERATION_MISMATCH");
    }
    if (ledgerIds.has(entry.ledgerEntryId)) {
      throw new Error("DUPLICATE_PAYOUT_LEDGER_ENTRY");
    }
    ledgerIds.add(entry.ledgerEntryId);

    const item = items.get(entry.payoutItemId);
    if (!item || matchedItems.has(entry.payoutItemId)) {
      throw new Error("PAYOUT_LEDGER_ITEM_MISMATCH");
    }
    matchedItems.add(entry.payoutItemId);

    if (
      entry.userId !== item.userId ||
      entry.communityId !== item.communityId ||
      entry.assetType !== item.assetType ||
      entry.currencyCode !== item.currencyCode ||
      entry.gameCurrencyName !== item.gameCurrencyName ||
      !compareAbsoluteAmounts(entry.amount, item.amount)
    ) {
      throw new Error("PAYOUT_LEDGER_SCOPE_MISMATCH");
    }

    const amount = decimalParts(entry.amount);
    if (amount.zero || amount.fractionDigits > 4) {
      throw new Error("INVALID_PAYOUT_LEDGER_AMOUNT");
    }

    if (input.operationKind === "PAYOUT") {
      if (entry.payoutEntryKind !== "PAYOUT" || amount.negative) {
        throw new Error("INVALID_PAYOUT_LEDGER_DIRECTION");
      }
    } else if (
      entry.payoutEntryKind !== "REVERSAL" ||
      !amount.negative
    ) {
      throw new Error("INVALID_REVERSAL_LEDGER_DIRECTION");
    }

    if (item.assetType === "POINTS") {
      requireText(entry.walletId, "POINTS_PAYOUT_WALLET_REQUIRED");
    } else if (entry.walletId !== null) {
      throw new Error("NON_POINTS_PAYOUT_MUST_NOT_USE_WALLET");
    }
  }

  if (matchedItems.size !== items.size) {
    throw new Error("MISSING_PAYOUT_LEDGER_ENTRY");
  }
}
