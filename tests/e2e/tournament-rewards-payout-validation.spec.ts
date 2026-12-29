import { expect, test } from "@playwright/test";
import {
  validateExternalTransferTransition,
  validatePayoutLedgerCompatibility,
  validatePayoutProofScope,
  validatePayoutScope,
  validateReversalScope,
  type PayoutLedgerEntryInput,
  type PayoutProofInput,
} from "../../src/lib/rewards/payout-validation";
import type { PayoutIntentItem } from "../../src/lib/rewards/fingerprints";

const ownerId = "platform-owner-1";
const otherUserId = "user-2";
const operationId = "operation-1";
const batchId = "batch-1";

function pointsItem(
  overrides: Partial<PayoutIntentItem> = {},
): PayoutIntentItem {
  return {
    payoutItemId: "item-1",
    userId: "recipient-1",
    communityId: "community-1",
    assetType: "POINTS",
    amount: "100.0000",
    currencyCode: null,
    gameCurrencyName: null,
    ...overrides,
  };
}

function cashItem(
  overrides: Partial<PayoutIntentItem> = {},
): PayoutIntentItem {
  return {
    payoutItemId: "item-cash-1",
    userId: "recipient-1",
    communityId: "community-1",
    assetType: "CASH",
    amount: "25.50",
    currencyCode: "EUR",
    gameCurrencyName: null,
    ...overrides,
  };
}

function proof(
  overrides: Partial<PayoutProofInput> = {},
): PayoutProofInput {
  return {
    id: "proof-1",
    operationId,
    payoutItemId: "item-cash-1",
    proofKind: "PAYOUT",
    provider: "verified-bank-channel",
    assetType: "CASH",
    currencyCode: "EUR",
    gameCurrencyName: null,
    externalReference: "transfer-reference-1",
    evidenceReference: "evidence-reference-1",
    amount: "25.5000",
    verifiedByUserId: ownerId,
    verifiedAt: "2026-12-29T12:00:00.000Z",
    ...overrides,
  };
}

function ledgerEntry(
  overrides: Partial<PayoutLedgerEntryInput> = {},
): PayoutLedgerEntryInput {
  return {
    ledgerEntryId: "ledger-1",
    operationId,
    payoutItemId: "item-1",
    userId: "recipient-1",
    communityId: "community-1",
    assetType: "POINTS",
    amount: "100.0000",
    currencyCode: null,
    gameCurrencyName: null,
    payoutEntryKind: "PAYOUT",
    walletId: "wallet-1",
    ...overrides,
  };
}

test.describe("payout validation: operation scope", () => {
  test("accepts a valid points payout owned by the current platform owner", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [pointsItem()],
      }),
    ).not.toThrow();
  });

  test("rejects an executor who is not the current platform owner", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: otherUserId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [pointsItem()],
      }),
    ).toThrow("PAYOUT_EXECUTOR_NOT_CURRENT_OWNER");
  });

  test("rejects an empty payout item set", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [],
      }),
    ).toThrow("EMPTY_PAYOUT_ITEMS");
  });

  test("rejects duplicate payout item identifiers", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [
          pointsItem(),
          pointsItem({ userId: "recipient-2" }),
        ],
      }),
    ).toThrow("DUPLICATE_PAYOUT_ITEM");
  });

  test("rejects a zero payout amount", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [pointsItem({ amount: "0" })],
      }),
    ).toThrow("INVALID_PAYOUT_AMOUNT");
  });

  test("rejects a negative payout amount", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [pointsItem({ amount: "-1" })],
      }),
    ).toThrow("INVALID_PAYOUT_AMOUNT");
  });

  test("rejects amounts with more than four decimal places", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [pointsItem({ amount: "1.12345" })],
      }),
    ).toThrow("INVALID_PAYOUT_AMOUNT");
  });

  test("rejects mixed asset scopes in one operation", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [
          pointsItem(),
          cashItem(),
        ],
      }),
    ).toThrow("MIXED_PAYOUT_ASSET_SCOPE");
  });

  test("rejects a payout referencing a reversal operation", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: "reversal-1",
        items: [pointsItem()],
      }),
    ).toThrow("PAYOUT_CANNOT_REFERENCE_REVERSAL");
  });

  test("requires a reversal reference for reversal operations", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "REVERSAL",
        reversalOfOperationId: null,
        items: [pointsItem()],
      }),
    ).toThrow("REVERSAL_REFERENCE_REQUIRED");
  });

  test("accepts a valid cash asset scope", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [cashItem()],
      }),
    ).not.toThrow();
  });

  test("rejects invalid cash currency fields", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [cashItem({ currencyCode: "EURO" })],
      }),
    ).toThrow("INVALID_CASH_CURRENCY_FIELDS");
  });

  test("rejects invalid game currency fields", () => {
    expect(() =>
      validatePayoutScope({
        executorUserId: ownerId,
        currentOwnerUserId: ownerId,
        batchId,
        operationKind: "PAYOUT",
        reversalOfOperationId: null,
        items: [
          pointsItem({
            assetType: "GAME_CURRENCY",
            currencyCode: null,
            gameCurrencyName: " ",
          }),
        ],
      }),
    ).toThrow("INVALID_GAME_CURRENCY_FIELDS");
  });
});

test.describe("payout validation: proof scope", () => {
  test("accepts a complete owner-verified cash payout proof", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [proof()],
      }),
    ).not.toThrow();
  });

  test("does not require external proof for points-only payouts", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [pointsItem()],
        proofs: [],
      }),
    ).not.toThrow();
  });

  test("rejects a proof belonging to another operation", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [
          proof({ operationId: "different-operation" }),
        ],
      }),
    ).toThrow("PAYOUT_PROOF_OPERATION_MISMATCH");
  });

  test("rejects proof verified by a non-owner", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [
          proof({ verifiedByUserId: otherUserId }),
        ],
      }),
    ).toThrow("PAYOUT_PROOF_NOT_VERIFIED_BY_PLATFORM_OWNER");
  });

  test("rejects a proof for an item outside the operation", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [
          proof({ payoutItemId: "unknown-item" }),
        ],
      }),
    ).toThrow("PAYOUT_PROOF_ITEM_OUTSIDE_OPERATION");
  });

  test("rejects a proof with a mismatched amount", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [
          proof({ amount: "25.51" }),
        ],
      }),
    ).toThrow("PAYOUT_PROOF_SCOPE_MISMATCH");
  });

  test("rejects a missing required proof for a cash item", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [],
      }),
    ).toThrow("MISSING_REQUIRED_PAYOUT_PROOF");
  });

  test("rejects duplicate proofs for the same item and kind", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [
          proof(),
          proof({ id: "proof-2" }),
        ],
      }),
    ).toThrow("DUPLICATE_PAYOUT_PROOF");
  });

  test("requires refund proofs for reversal operations", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "REVERSAL",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [proof()],
      }),
    ).toThrow("PAYOUT_PROOF_KIND_MISMATCH");
  });

  test("accepts a correctly scoped refund proof", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "REVERSAL",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [
          proof({ proofKind: "REFUND" }),
        ],
      }),
    ).not.toThrow();
  });

  test("rejects an invalid proof timestamp", () => {
    expect(() =>
      validatePayoutProofScope({
        operationId,
        operationKind: "PAYOUT",
        platformOwnerUserId: ownerId,
        items: [cashItem()],
        proofs: [
          proof({ verifiedAt: "invalid-date" }),
        ],
      }),
    ).toThrow("INVALID_PAYOUT_PROOF_VERIFIED_AT");
  });
});

test.describe("payout validation: external transfer transitions", () => {
  test("allows NOT_STARTED to STARTED", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "NOT_STARTED",
        to: "STARTED",
      }),
    ).not.toThrow();
  });

  test("allows STARTED to UNKNOWN", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "STARTED",
        to: "UNKNOWN",
      }),
    ).not.toThrow();
  });

  test("allows STARTED to COMPLETED", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "STARTED",
        to: "COMPLETED",
      }),
    ).not.toThrow();
  });

  test("allows UNKNOWN to NO_TRANSFER_CONFIRMED with evidence", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "UNKNOWN",
        to: "NO_TRANSFER_CONFIRMED",
        noTransferEvidence: "Provider confirmed no transfer",
        noTransferVerifiedById: ownerId,
        noTransferVerifiedAt: "2026-12-29T12:00:00.000Z",
      }),
    ).not.toThrow();
  });

  test("rejects NO_TRANSFER_CONFIRMED without evidence", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "UNKNOWN",
        to: "NO_TRANSFER_CONFIRMED",
        noTransferVerifiedById: ownerId,
        noTransferVerifiedAt: "2026-12-29T12:00:00.000Z",
      }),
    ).toThrow("NO_TRANSFER_EVIDENCE_REQUIRED");
  });

  test("rejects NO_TRANSFER_CONFIRMED without a verifier", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "UNKNOWN",
        to: "NO_TRANSFER_CONFIRMED",
        noTransferEvidence: "No transfer confirmed",
        noTransferVerifiedAt: "2026-12-29T12:00:00.000Z",
      }),
    ).toThrow("NO_TRANSFER_VERIFIER_REQUIRED");
  });

  test("rejects an invalid transition from COMPLETED", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "COMPLETED",
        to: "STARTED",
      }),
    ).toThrow("INVALID_EXTERNAL_TRANSFER_TRANSITION");
  });

  test("allows an unchanged valid state", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "STARTED",
        to: "STARTED",
      }),
    ).not.toThrow();
  });

  test("rejects an invalid transfer state", () => {
    expect(() =>
      validateExternalTransferTransition({
        from: "INVALID" as never,
        to: "STARTED",
      }),
    ).toThrow("INVALID_EXTERNAL_TRANSFER_STATE");
  });
});

test.describe("payout validation: reversal scope", () => {
  test("accepts an exact reversal of a completed payout", () => {
    const item = pointsItem();

    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "PAYOUT",
        originalOperationStatus: "COMPLETED",
        originalItems: [item],
        reversalItems: [{ ...item }],
      }),
    ).not.toThrow();
  });

  test("rejects reversal of a non-completed payout", () => {
    const item = pointsItem();

    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "PAYOUT",
        originalOperationStatus: "PROCESSING",
        originalItems: [item],
        reversalItems: [{ ...item }],
      }),
    ).toThrow("REVERSAL_SOURCE_NOT_COMPLETED");
  });

  test("rejects reversal of another reversal", () => {
    const item = pointsItem();

    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "REVERSAL",
        originalOperationStatus: "COMPLETED",
        originalItems: [item],
        reversalItems: [{ ...item }],
      }),
    ).toThrow("REVERSAL_SOURCE_MUST_BE_PAYOUT");
  });

  test("rejects incomplete reversal coverage", () => {
    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "PAYOUT",
        originalOperationStatus: "COMPLETED",
        originalItems: [
          pointsItem(),
          pointsItem({
            payoutItemId: "item-2",
            userId: "recipient-2",
          }),
        ],
        reversalItems: [pointsItem()],
      }),
    ).toThrow("REVERSAL_MUST_EXACTLY_COVER_ORIGINAL_PAYOUT");
  });

  test("rejects a reversal with a mismatched amount", () => {
    const original = pointsItem();

    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "PAYOUT",
        originalOperationStatus: "COMPLETED",
        originalItems: [original],
        reversalItems: [
          pointsItem({ amount: "99" }),
        ],
      }),
    ).toThrow("REVERSAL_ITEM_SCOPE_MISMATCH");
  });

  test("rejects a reversal with a mismatched recipient", () => {
    const original = pointsItem();

    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "PAYOUT",
        originalOperationStatus: "COMPLETED",
        originalItems: [original],
        reversalItems: [
          pointsItem({ userId: "different-recipient" }),
        ],
      }),
    ).toThrow("REVERSAL_ITEM_SCOPE_MISMATCH");
  });

  test("rejects duplicate original payout items", () => {
    const item = pointsItem();

    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "PAYOUT",
        originalOperationStatus: "COMPLETED",
        originalItems: [item, { ...item }],
        reversalItems: [item, { ...item }],
      }),
    ).toThrow("DUPLICATE_ORIGINAL_PAYOUT_ITEM");
  });

  test("rejects duplicate reversal items", () => {
    const item = pointsItem();

    expect(() =>
      validateReversalScope({
        operationKind: "REVERSAL",
        originalOperationId: operationId,
        originalOperationKind: "PAYOUT",
        originalOperationStatus: "COMPLETED",
        originalItems: [
          item,
          pointsItem({
            payoutItemId: "item-2",
            userId: "recipient-2",
          }),
        ],
        reversalItems: [
          item,
          { ...item },
        ],
      }),
    ).toThrow("DUPLICATE_REVERSAL_ITEM");
  });
});

test.describe("payout validation: ledger compatibility", () => {
  test("accepts one matching positive points payout ledger entry", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [pointsItem()],
        ledgerEntries: [ledgerEntry()],
      }),
    ).not.toThrow();
  });

  test("accepts one matching negative reversal ledger entry", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "REVERSAL",
        items: [pointsItem()],
        ledgerEntries: [
          ledgerEntry({
            amount: "-100.0000",
            payoutEntryKind: "REVERSAL",
          }),
        ],
      }),
    ).not.toThrow();
  });

  test("rejects a ledger entry belonging to another operation", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [pointsItem()],
        ledgerEntries: [
          ledgerEntry({ operationId: "different-operation" }),
        ],
      }),
    ).toThrow("PAYOUT_LEDGER_OPERATION_MISMATCH");
  });

  test("rejects a ledger entry with a mismatched item amount", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [pointsItem()],
        ledgerEntries: [
          ledgerEntry({ amount: "99" }),
        ],
      }),
    ).toThrow("PAYOUT_LEDGER_SCOPE_MISMATCH");
  });

  test("rejects a positive reversal ledger entry", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "REVERSAL",
        items: [pointsItem()],
        ledgerEntries: [
          ledgerEntry({
            payoutEntryKind: "REVERSAL",
          }),
        ],
      }),
    ).toThrow("INVALID_REVERSAL_LEDGER_DIRECTION");
  });

  test("rejects a negative payout ledger entry", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [pointsItem()],
        ledgerEntries: [
          ledgerEntry({ amount: "-100" }),
        ],
      }),
    ).toThrow("INVALID_PAYOUT_LEDGER_DIRECTION");
  });

  test("rejects a points ledger entry without a wallet", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [pointsItem()],
        ledgerEntries: [
          ledgerEntry({ walletId: null }),
        ],
      }),
    ).toThrow("POINTS_PAYOUT_WALLET_REQUIRED");
  });

  test("rejects a non-points ledger entry with a wallet", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [cashItem()],
        ledgerEntries: [
          ledgerEntry({
            payoutItemId: "item-cash-1",
            assetType: "CASH",
            amount: "25.50",
            currencyCode: "EUR",
            gameCurrencyName: null,
            walletId: "wallet-1",
          }),
        ],
      }),
    ).toThrow("NON_POINTS_PAYOUT_MUST_NOT_USE_WALLET");
  });

  test("rejects a missing ledger entry", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [pointsItem()],
        ledgerEntries: [],
      }),
    ).toThrow("PAYOUT_LEDGER_ENTRY_COUNT_MISMATCH");
  });

  test("rejects duplicate ledger entry identifiers", () => {
    expect(() =>
      validatePayoutLedgerCompatibility({
        operationId,
        operationKind: "PAYOUT",
        items: [pointsItem()],
        ledgerEntries: [
          ledgerEntry(),
          ledgerEntry({
            payoutItemId: "item-2",
          }),
        ],
      }),
    ).toThrow("PAYOUT_LEDGER_ENTRY_COUNT_MISMATCH");
  });
});
