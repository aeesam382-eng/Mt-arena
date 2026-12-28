import type {
  PayoutIntentItem,
  PayoutProofFingerprintInput,
  RewardPayoutKind,
} from "./fingerprints";
import type { PayoutProofInput } from "./payout-validation";
import { validatePayoutProofScope } from "./payout-validation";

export type ManualPayoutInstructionInput = PayoutIntentItem & {
  /**
   * The exact destination already confirmed for this payout item.
   * For example, a confirmed game-player identifier or a verified payment
   * destination reference. This module never derives or guesses it.
   */
  destinationReference: string;
};

export type ManualPayoutInstruction = {
  operationId: string;
  operationKind: RewardPayoutKind;
  proofKind: PayoutProofFingerprintInput["proofKind"];
  payoutItemId: string;
  recipientUserId: string;
  communityId: string;
  destinationReference: string;
  assetType: PayoutIntentItem["assetType"];
  amount: string;
  currencyCode: string | null;
  gameCurrencyName: string | null;
};

export type ManualPayoutInstructionsInput = {
  operationId: string;
  operationKind: RewardPayoutKind;
  items: readonly ManualPayoutInstructionInput[];
};

export type ManualPayoutEvidenceInput = {
  operationId: string;
  operationKind: RewardPayoutKind;
  currentOwnerUserId: string;
  items: readonly PayoutIntentItem[];
  proofs: readonly PayoutProofInput[];
};

const MAX_AMOUNT_FRACTION_DIGITS = 4;

function requireText(value: string, code: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(code);
  }
  return value.trim();
}

/**
 * Canonicalizes a positive decimal without converting through JS floating
 * point. The database precision for payout amounts is Decimal(18, 4).
 */
function normalizePositiveAmount(value: string | number): string {
  const source = String(value).trim();
  const match = /^(\d+)(?:\.(\d+))?$/.exec(source);
  if (!match) throw new Error("INVALID_MANUAL_PAYOUT_AMOUNT");

  const integer = match[1].replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  if (integer === "0" && fraction.length === 0) {
    throw new Error("INVALID_MANUAL_PAYOUT_AMOUNT");
  }
  if (fraction.length > MAX_AMOUNT_FRACTION_DIGITS) {
    throw new Error("INVALID_MANUAL_PAYOUT_AMOUNT_PRECISION");
  }
  if (integer.length > 14 || (integer.length === 14 && fraction.length > 4)) {
    throw new Error("MANUAL_PAYOUT_AMOUNT_OUT_OF_RANGE");
  }

  return integer + (fraction ? "." + fraction : "");
}

/**
 * Produces a human-executable instruction list only.
 *
 * It does not contact a bank, game publisher, payment gateway, or other
 * external system; it does not claim that a transfer was attempted or
 * completed; and it does not write database state. The caller must persist
 * the operation's STARTED transition before an operator performs transfers.
 */
export function buildManualPayoutInstructions(
  input: ManualPayoutInstructionsInput,
): readonly ManualPayoutInstruction[] {
  const operationId = requireText(input.operationId, "INVALID_PAYOUT_OPERATION_ID");
  if (input.operationKind !== "PAYOUT" && input.operationKind !== "REVERSAL") {
    throw new Error("INVALID_PAYOUT_OPERATION_KIND");
  }
  if (input.items.length === 0) throw new Error("EMPTY_PAYOUT_ITEMS");

  const seen = new Set<string>();
  const proofKind: ManualPayoutInstruction["proofKind"] =
    input.operationKind === "PAYOUT" ? "PAYOUT" : "REFUND";

  const instructions = input.items
    .filter((item) => item.assetType !== "POINTS")
    .map((item): ManualPayoutInstruction => {
      const payoutItemId = requireText(item.payoutItemId, "INVALID_PAYOUT_ITEM_ID");
      if (seen.has(payoutItemId)) throw new Error("DUPLICATE_PAYOUT_ITEM");
      seen.add(payoutItemId);

      if (
        item.assetType !== "CASH" &&
        item.assetType !== "GAME_CURRENCY"
      ) {
        throw new Error("INVALID_PAYOUT_ASSET_TYPE");
      }

      const destinationReference = requireText(
        item.destinationReference,
        "MANUAL_PAYOUT_DESTINATION_REQUIRED",
      );
      const amount = normalizePositiveAmount(item.amount);

      if (item.assetType === "CASH") {
        if (
          typeof item.currencyCode !== "string" ||
          !/^[A-Z]{3}$/.test(item.currencyCode) ||
          item.gameCurrencyName !== null
        ) {
          throw new Error("INVALID_CASH_CURRENCY_FIELDS");
        }
      } else if (
        item.currencyCode !== null ||
        typeof item.gameCurrencyName !== "string" ||
        item.gameCurrencyName.trim().length === 0
      ) {
        throw new Error("INVALID_GAME_CURRENCY_FIELDS");
      }

      return {
        operationId,
        operationKind: input.operationKind,
        proofKind,
        payoutItemId,
        recipientUserId: requireText(item.userId, "INVALID_PAYOUT_RECIPIENT"),
        communityId: requireText(item.communityId, "INVALID_PAYOUT_COMMUNITY"),
        destinationReference,
        assetType: item.assetType,
        amount,
        currencyCode: item.currencyCode,
        gameCurrencyName: item.gameCurrencyName,
      };
    })
    .sort((left, right) => left.payoutItemId.localeCompare(right.payoutItemId));

  return Object.freeze(instructions);
}

/**
 * Validates owner-submitted evidence for the entire operation.
 *
 * Every non-points item must have exactly one proof of the operation's
 * required kind (PAYOUT or REFUND). Proof scope, amount, asset, operation,
 * verifier, timestamp, and per-item uniqueness are delegated to the shared
 * payout validation contract. A proof is evidence supplied after a real
 * external action; this function never manufactures or verifies a transfer.
 */
export function validateManualPayoutEvidence(
  input: ManualPayoutEvidenceInput,
): void {
  requireText(input.operationId, "INVALID_PAYOUT_OPERATION_ID");
  requireText(input.currentOwnerUserId, "INVALID_CURRENT_PLATFORM_OWNER");

  if (input.items.length === 0) throw new Error("EMPTY_PAYOUT_ITEMS");

  for (const proof of input.proofs) {
    if (proof.assetType === "POINTS") {
      throw new Error("POINTS_PAYOUT_CANNOT_HAVE_EXTERNAL_PROOF");
    }
  }

  validatePayoutProofScope({
    operationId: input.operationId,
    operationKind: input.operationKind,
    platformOwnerUserId: input.currentOwnerUserId,
    items: input.items,
    proofs: input.proofs,
  });
}

/**
 * The evidence shape accepted from the owner after a real manual transfer.
 * The provider field must identify the actual external service or channel;
 * "manual" is a workflow mode, not a provider identity.
 */
export type ManualPayoutEvidence = PayoutProofInput;
