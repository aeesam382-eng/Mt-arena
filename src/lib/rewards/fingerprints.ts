import { createHash } from "node:crypto";

export type RewardPayoutKind = "PAYOUT" | "REVERSAL";
export type RewardAssetType = "POINTS" | "CASH" | "GAME_CURRENCY";

export type PayoutIntentItem = {
  payoutItemId: string;
  userId: string;
  communityId: string;
  assetType: RewardAssetType;
  amount: string | number;
  currencyCode: string | null;
  gameCurrencyName: string | null;
};

export type PayoutIntentFingerprintInput = {
  batchId: string;
  operationKind: RewardPayoutKind;
  ownerUserId: string;
  reversalOfOperationId: string | null;
  items: readonly PayoutIntentItem[];
};

export type PayoutProofFingerprintInput = {
  payoutItemId: string;
  proofKind: "PAYOUT" | "REFUND";
  provider: string;
  assetType: RewardAssetType;
  currencyCode: string | null;
  gameCurrencyName: string | null;
  externalReference: string;
  evidenceReference: string;
  amount: string | number;
  verifiedByUserId: string;
};

export type PayoutLedgerFingerprintInput = {
  ledgerEntryId: string;
  payoutItemId: string;
  userId: string;
  communityId: string;
  assetType: RewardAssetType;
  amount: string | number;
  currencyCode: string | null;
  gameCurrencyName: string | null;
  payoutEntryKind: "PAYOUT" | "REVERSAL";
};

export type PayoutFinalFingerprintInput = {
  operationId: string;
  operationKind: RewardPayoutKind;
  intentFingerprint: string;
  completedByUserId: string;
  externalTransferState: "NOT_REQUIRED" | "COMPLETED";
  proofs: readonly PayoutProofFingerprintInput[];
  ledgerEntries: readonly PayoutLedgerFingerprintInput[];
};

function normalizeDecimal(value: string | number): string {
  const source = String(value).trim();
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(source);
  if (!match) throw new Error("INVALID_FINGERPRINT_AMOUNT");

  const integer = match[2].replace(/^0+(?=\d)/, "");
  const fraction = (match[3] ?? "").replace(/0+$/, "");
  const isZero = integer === "0" && fraction.length === 0;
  const sign = isZero ? "" : match[1];
  return sign + integer + (fraction ? "." + fraction : "");
}

function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("INVALID_FINGERPRINT_VALUE");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const prototype = Object.getPrototypeOf(record);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("INVALID_FINGERPRINT_VALUE");
    }
    const keys = Object.keys(record).sort();
    return "{" + keys.map((key) => {
      if (record[key] === undefined) throw new Error("INVALID_FINGERPRINT_VALUE");
      return JSON.stringify(key) + ":" + canonicalJson(record[key]);
    }).join(",") + "}";
  }
  throw new Error("INVALID_FINGERPRINT_VALUE");
}

function sha256(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

/** Stable intent hash: item order and object-key insertion order do not affect it. */
export function createIntentFingerprint(input: PayoutIntentFingerprintInput): string {
  if (!input.batchId.trim() || !input.ownerUserId.trim() || input.items.length === 0) {
    throw new Error("INVALID_PAYOUT_INTENT");
  }

  const items = input.items.map((item) => {
    const amount = normalizeDecimal(item.amount);
    if (amount.startsWith("-") || amount === "0") throw new Error("INVALID_PAYOUT_INTENT_AMOUNT");
    if (!item.payoutItemId.trim() || !item.userId.trim() || !item.communityId.trim()) {
      throw new Error("INVALID_PAYOUT_INTENT_ITEM");
    }
    return {
      payoutItemId: item.payoutItemId,
      userId: item.userId,
      communityId: item.communityId,
      assetType: item.assetType,
      amount,
      currencyCode: item.currencyCode,
      gameCurrencyName: item.gameCurrencyName,
    };
  }).sort((a, b) => a.payoutItemId.localeCompare(b.payoutItemId));

  if (new Set(items.map((item) => item.payoutItemId)).size !== items.length) {
    throw new Error("DUPLICATE_PAYOUT_INTENT_ITEM");
  }

  return sha256({
    version: 1,
    batchId: input.batchId,
    operationKind: input.operationKind,
    ownerUserId: input.ownerUserId,
    reversalOfOperationId: input.reversalOfOperationId,
    items,
  });
}

/** Final hash binds the completed operation to its complete proof and ledger sets. */
export function createFinalFingerprint(input: PayoutFinalFingerprintInput): string {
  if (!input.operationId.trim() || !input.intentFingerprint.trim() || !input.completedByUserId.trim()) {
    throw new Error("INVALID_PAYOUT_FINAL_STATE");
  }

  const proofs = input.proofs.map((proof) => ({
    payoutItemId: proof.payoutItemId,
    proofKind: proof.proofKind,
    provider: proof.provider,
    assetType: proof.assetType,
    currencyCode: proof.currencyCode,
    gameCurrencyName: proof.gameCurrencyName,
    externalReference: proof.externalReference,
    evidenceReference: proof.evidenceReference,
    amount: normalizeDecimal(proof.amount),
    verifiedByUserId: proof.verifiedByUserId,
  })).sort((a, b) =>
    a.payoutItemId.localeCompare(b.payoutItemId) ||
    a.proofKind.localeCompare(b.proofKind) ||
    a.externalReference.localeCompare(b.externalReference)
  );

  const ledgerEntries = input.ledgerEntries.map((entry) => ({
    ledgerEntryId: entry.ledgerEntryId,
    payoutItemId: entry.payoutItemId,
    userId: entry.userId,
    communityId: entry.communityId,
    assetType: entry.assetType,
    amount: normalizeDecimal(entry.amount),
    currencyCode: entry.currencyCode,
    gameCurrencyName: entry.gameCurrencyName,
    payoutEntryKind: entry.payoutEntryKind,
  })).sort((a, b) =>
    a.payoutItemId.localeCompare(b.payoutItemId) ||
    a.payoutEntryKind.localeCompare(b.payoutEntryKind) ||
    a.ledgerEntryId.localeCompare(b.ledgerEntryId)
  );

  return sha256({
    version: 1,
    operationId: input.operationId,
    operationKind: input.operationKind,
    intentFingerprint: input.intentFingerprint,
    completedByUserId: input.completedByUserId,
    externalTransferState: input.externalTransferState,
    proofs,
    ledgerEntries,
  });
}
