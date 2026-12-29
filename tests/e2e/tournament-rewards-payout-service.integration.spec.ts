import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";
import {
  beginPayoutOperation,
  beginPayoutReversal,
  completePayoutOperation,
  failPayoutOperation,
  markPayoutExternalTransferStarted,
} from "../../src/lib/rewards/payout-service";

const prisma = new PrismaClient();

const batchIds: string[] = [];
const userIds: string[] = [];
const gameIds: string[] = [];
const communityIds: string[] = [];

let ownerId: string;


type AssetType = "POINTS" | "GAME_CURRENCY";

type PayoutFixture = {
  batchId: string;
  itemId: string;
  recipientId: string;
  communityId: string;
  assetType: AssetType;
  amount: string;
};

function uniqueId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

async function ensurePlatformOwner(): Promise<void> {
  const rows = await prisma.$queryRaw<Array<{ user_id: string }>>`
    SELECT user_id
    FROM platform_owners
    WHERE singleton = TRUE
  `;

  if (rows.length > 1) {
    throw new Error("MULTIPLE_PLATFORM_OWNERS_FOUND");
  }

  if (rows.length === 1) {
    ownerId = rows[0].user_id;
    return;
  }

  ownerId = await prisma.$transaction(async (tx) => {
    const owner = await tx.user.create({
      data: {
        email: `${uniqueId("payout-owner")}@example.test`,
        displayName: "Payout integration owner",
      },
    });

    await tx.$executeRaw`
      INSERT INTO platform_owner_audits (
        id,
        action,
        actor_user_id,
        previous_owner_user_id,
        new_owner_user_id,
        reason,
        source_reference
      )
      VALUES (
        ${uniqueId("platform-owner-audit")},
        'INITIAL_ASSIGNMENT',
        NULL,
        NULL,
        ${owner.id},
        'Initial platform owner for disposable payout integration database',
        'tournament-rewards-payout-service.integration.spec.ts'
      )
    `;

    await tx.$executeRaw`
      INSERT INTO platform_owners (
        singleton,
        user_id,
        assigned_at
      )
      VALUES (
        TRUE,
        ${owner.id},
        NOW()
      )
    `;

    return owner.id;
  });
}

async function createFixture(
  assetType: AssetType,
  amount = "100.0000",
): Promise<PayoutFixture> {
  const suffix = uniqueId("payout-integration");

  const recipient = await prisma.user.create({
    data: {
      email: `${suffix}@example.test`,
      displayName: "Payout integration recipient",
    },
  });
  userIds.push(recipient.id);

  const game = await prisma.game.create({
    data: {
      slug: suffix,
      name: "Payout integration game",
      isEnabled: true,
    },
  });
  gameIds.push(game.id);

  const community = await prisma.community.create({
    data: {
      gameId: game.id,
      slug: suffix,
      name: "Payout integration community",
      isEnabled: true,
    },
  });
  communityIds.push(community.id);

  if (assetType === "POINTS") {
    await prisma.communityPointsWallet.create({
      data: {
        id: uniqueId("points-wallet"),
        userId: recipient.id,
        communityId: community.id,
      },
    });
  }

  const batch = await prisma.rewardPayoutBatch.create({
    data: {
      batchKey: uniqueId("payout-batch"),
      status: "APPROVED",
      preparedById: ownerId,
      approvedById: ownerId,
      approvedAt: new Date(),
      assetType,
    },
  });
  batchIds.push(batch.id);

  const item = await prisma.rewardPayoutItem.create({
    data: {
      batchId: batch.id,
      userId: recipient.id,
      communityId: community.id,
      assetType,
      currencyCode: null,
      gameCurrencyName:
        assetType === "GAME_CURRENCY" ? "Gems" : null,
      amount,
      status: "APPROVED",
      idempotencyKey: uniqueId("payout-item"),
      preparedById: ownerId,
      approvedById: ownerId,
      approvedAt: new Date(),
    },
  });

  return {
    batchId: batch.id,
    itemId: item.id,
    recipientId: recipient.id,
    communityId: community.id,
    assetType,
    amount,
  };
}

async function begin(
  fixture: PayoutFixture,
  idempotencyKey = uniqueId("payout-operation"),
) {
  return beginPayoutOperation({
    executorUserId: ownerId,
    batchId: fixture.batchId,
    idempotencyKey,
    reason: "PostgreSQL payout integration test",
  });
}

async function completeGameCurrencyPayout(
  fixture: PayoutFixture,
  operationId: string,
) {
  await markPayoutExternalTransferStarted({
    executorUserId: ownerId,
    operationId,
  });

  return completePayoutOperation({
    executorUserId: ownerId,
    operationId,
    proofs: [
      {
        id: uniqueId("payout-proof"),
        payoutItemId: fixture.itemId,
        operationId,
        proofKind: "PAYOUT",
        provider: "MANUAL_EXTERNAL_TRANSFER",
        assetType: "GAME_CURRENCY",
        currencyCode: null,
        gameCurrencyName: "Gems",
        externalReference: uniqueId("manual-transfer-reference"),
        evidenceReference: uniqueId("owner-verified-evidence"),
        amount: fixture.amount,
        verifiedByUserId: ownerId,
        verifiedAt: new Date(),
      },
    ],
  });
}

test.describe("Reward payout service PostgreSQL integration", () => {
  test.beforeAll(async () => {
    await ensurePlatformOwner();
  });

  test.afterAll(async () => {
    if (batchIds.length > 0) {
      const operations = await prisma.rewardPayoutOperation.findMany({
        where: {
          batchId: { in: batchIds },
        },
        select: { id: true },
      });

      const operationIds = operations.map((operation) => operation.id);

      if (operationIds.length > 0) {
        await prisma.rewardPayoutProof.deleteMany({
          where: {
            operationId: { in: operationIds },
          },
        });

        await prisma.rewardLedger.deleteMany({
          where: {
            payoutOperationId: { in: operationIds },
          },
        });

        await prisma.rewardPayoutOperation.deleteMany({
          where: {
            id: { in: operationIds },
          },
        });
      }

      await prisma.rewardPayoutItem.deleteMany({
        where: {
          batchId: { in: batchIds },
        },
      });

      await prisma.rewardPayoutBatch.deleteMany({
        where: {
          id: { in: batchIds },
        },
      });
    }

    if (communityIds.length > 0) {
      await prisma.communityPointsWallet.deleteMany({
        where: {
          communityId: { in: communityIds },
        },
      });

      await prisma.community.deleteMany({
        where: {
          id: { in: communityIds },
        },
      });
    }

    if (gameIds.length > 0) {
      await prisma.game.deleteMany({
        where: {
          id: { in: gameIds },
        },
      });
    }

    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: {
          id: { in: userIds },
        },
      });
    }

    await prisma.$disconnect();
  });

  test("completes a points payout and persists exactly one positive ledger entry", async () => {
    const fixture = await createFixture("POINTS");

    const operation = await begin(fixture);

    const completed = await completePayoutOperation({
      executorUserId: ownerId,
      operationId: operation.id,
      proofs: [],
    });

    expect(completed.status).toBe("COMPLETED");
    expect(completed.externalTransferState).toBe("NOT_REQUIRED");

    const batch = await prisma.rewardPayoutBatch.findUniqueOrThrow({
      where: { id: fixture.batchId },
    });

    const item = await prisma.rewardPayoutItem.findUniqueOrThrow({
      where: { id: fixture.itemId },
    });

    const ledgerEntries = await prisma.rewardLedger.findMany({
      where: {
        payoutOperationId: operation.id,
      },
    });

    expect(batch.status).toBe("PAID");
    expect(item.status).toBe("PAID");
    expect(item.paidAt).toBeInstanceOf(Date);

    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].assetType).toBe("POINTS");
    expect(ledgerEntries[0].amount.toString()).toBe("100");
    expect(ledgerEntries[0].payoutEntryKind).toBe("PAYOUT");
    expect(ledgerEntries[0].walletId).not.toBeNull();

    const wallet = await prisma.communityPointsWallet.findUniqueOrThrow({
      where: {
        userId_communityId: {
          userId: fixture.recipientId,
          communityId: fixture.communityId,
        },
      },
    });

    expect(ledgerEntries[0].walletId).toBe(wallet.id);
  });

  test("completes game currency payout only with matching owner-verified proof", async () => {
    const fixture = await createFixture("GAME_CURRENCY", "250.0000");

    const operation = await begin(fixture);
    const completed = await completeGameCurrencyPayout(
      fixture,
      operation.id,
    );

    expect(completed.status).toBe("COMPLETED");
    expect(completed.externalTransferState).toBe("COMPLETED");

    const proofs = await prisma.rewardPayoutProof.findMany({
      where: {
        operationId: operation.id,
      },
    });

    expect(proofs).toHaveLength(1);
    expect(proofs[0].payoutItemId).toBe(fixture.itemId);
    expect(proofs[0].proofKind).toBe("PAYOUT");
    expect(proofs[0].assetType).toBe("GAME_CURRENCY");
    expect(proofs[0].gameCurrencyName).toBe("Gems");
    expect(proofs[0].verifiedByUserId).toBe(ownerId);
    expect(proofs[0].amount.toString()).toBe("250");

    const ledgerEntries = await prisma.rewardLedger.findMany({
      where: {
        payoutOperationId: operation.id,
      },
    });

    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].assetType).toBe("GAME_CURRENCY");
    expect(ledgerEntries[0].gameCurrencyName).toBe("Gems");
    expect(ledgerEntries[0].walletId).toBeNull();
  });

  test("allows retry after a failed payout and completes the new operation", async () => {
    const fixture = await createFixture("POINTS");

    const firstOperation = await begin(fixture);

    const failed = await failPayoutOperation({
      executorUserId: ownerId,
      operationId: firstOperation.id,
      failureReason: "Integration test: safe retry before transfer",
    });

    expect(failed.status).toBe("FAILED");
    expect(failed.failureReason).toBe(
      "Integration test: safe retry before transfer",
    );

    const batchAfterFailure =
      await prisma.rewardPayoutBatch.findUniqueOrThrow({
        where: { id: fixture.batchId },
      });

    const itemAfterFailure =
      await prisma.rewardPayoutItem.findUniqueOrThrow({
        where: { id: fixture.itemId },
      });

    expect(batchAfterFailure.status).toBe("APPROVED");
    expect(itemAfterFailure.status).toBe("APPROVED");
    expect(itemAfterFailure.paidAt).toBeNull();

    const retryOperation = await begin(
      fixture,
      uniqueId("payout-retry"),
    );

    expect(retryOperation.id).not.toBe(firstOperation.id);
    expect(retryOperation.status).toBe("PROCESSING");

    const completed = await completePayoutOperation({
      executorUserId: ownerId,
      operationId: retryOperation.id,
      proofs: [],
    });

    expect(completed.status).toBe("COMPLETED");

    const ledgerEntries = await prisma.rewardLedger.findMany({
      where: {
        payoutOperationId: retryOperation.id,
      },
    });

    expect(ledgerEntries).toHaveLength(1);
    expect(ledgerEntries[0].amount.toString()).toBe("100");

    const oldOperation = await prisma.rewardPayoutOperation.findUniqueOrThrow({
      where: { id: firstOperation.id },
    });

    expect(oldOperation.status).toBe("FAILED");
  });

  test("reverses the complete points payout with one matching negative ledger entry", async () => {
    const fixture = await createFixture("POINTS");

    const payoutOperation = await begin(fixture);

    const payoutCompleted = await completePayoutOperation({
      executorUserId: ownerId,
      operationId: payoutOperation.id,
      proofs: [],
    });

    expect(payoutCompleted.status).toBe("COMPLETED");

    const reversalOperation = await beginPayoutReversal({
      executorUserId: ownerId,
      originalOperationId: payoutOperation.id,
      idempotencyKey: uniqueId("payout-reversal"),
      reason: "Integration test: full payout reversal",
    });

    expect(reversalOperation.kind).toBe("REVERSAL");
    expect(reversalOperation.status).toBe("PROCESSING");

    const reversed = await completePayoutOperation({
      executorUserId: ownerId,
      operationId: reversalOperation.id,
      proofs: [],
    });

    expect(reversed.status).toBe("COMPLETED");

    const batch = await prisma.rewardPayoutBatch.findUniqueOrThrow({
      where: { id: fixture.batchId },
    });

    const item = await prisma.rewardPayoutItem.findUniqueOrThrow({
      where: { id: fixture.itemId },
    });

    expect(batch.status).toBe("APPROVED");
    expect(item.status).toBe("APPROVED");
    expect(item.paidAt).toBeNull();

    const originalLedger = await prisma.rewardLedger.findMany({
      where: {
        payoutOperationId: payoutOperation.id,
      },
    });

    const reversalLedger = await prisma.rewardLedger.findMany({
      where: {
        payoutOperationId: reversalOperation.id,
      },
    });

    expect(originalLedger).toHaveLength(1);
    expect(originalLedger[0].amount.toString()).toBe("100");
    expect(originalLedger[0].payoutEntryKind).toBe("PAYOUT");

    expect(reversalLedger).toHaveLength(1);
    expect(reversalLedger[0].amount.toString()).toBe("-100");
    expect(reversalLedger[0].payoutEntryKind).toBe("REVERSAL");
    expect(reversalLedger[0].rewardPayoutItemId).toBe(fixture.itemId);
  });

  test("rejects payout execution by a user who is not the platform owner", async () => {
    const fixture = await createFixture("POINTS");

    const otherUser = await prisma.user.create({
      data: {
        email: `${uniqueId("non-owner")}@example.test`,
        displayName: "Non-owner payout executor",
      },
    });
    userIds.push(otherUser.id);

    await expect(
      beginPayoutOperation({
        executorUserId: otherUser.id,
        batchId: fixture.batchId,
        idempotencyKey: uniqueId("non-owner-operation"),
        reason: "Unauthorized payout attempt",
      }),
    ).rejects.toThrow("PAYOUT_EXECUTOR_NOT_CURRENT_OWNER");

    const batch = await prisma.rewardPayoutBatch.findUniqueOrThrow({
      where: { id: fixture.batchId },
    });

    expect(batch.status).toBe("APPROVED");

    const operations = await prisma.rewardPayoutOperation.findMany({
      where: {
        batchId: fixture.batchId,
      },
    });

    expect(operations).toHaveLength(0);
  });

  test("rejects game currency completion when an item proof is missing", async () => {
    const fixture = await createFixture("GAME_CURRENCY", "75.0000");

    const operation = await begin(fixture);

    await markPayoutExternalTransferStarted({
      executorUserId: ownerId,
      operationId: operation.id,
    });

    await expect(
      completePayoutOperation({
        executorUserId: ownerId,
        operationId: operation.id,
        proofs: [],
      }),
    ).rejects.toThrow("MISSING_REQUIRED_PAYOUT_PROOF");

    const persistedOperation =
      await prisma.rewardPayoutOperation.findUniqueOrThrow({
        where: { id: operation.id },
      });

    expect(persistedOperation.status).toBe("PROCESSING");
    expect(persistedOperation.externalTransferState).toBe("STARTED");

    const proofs = await prisma.rewardPayoutProof.findMany({
      where: {
        operationId: operation.id,
      },
    });

    const ledgerEntries = await prisma.rewardLedger.findMany({
      where: {
        payoutOperationId: operation.id,
      },
    });

    expect(proofs).toHaveLength(0);
    expect(ledgerEntries).toHaveLength(0);
  });

  test("rejects reusing an idempotency key with a different payout intent", async () => {
    const firstFixture = await createFixture("POINTS");
    const secondFixture = await createFixture("POINTS");

    const sharedKey = uniqueId("shared-idempotency-key");

    const firstOperation = await begin(firstFixture, sharedKey);

    expect(firstOperation.status).toBe("PROCESSING");

    await expect(
      begin(secondFixture, sharedKey),
    ).rejects.toThrow("PAYOUT_IDEMPOTENCY_CONFLICT");

    const secondBatch = await prisma.rewardPayoutBatch.findUniqueOrThrow({
      where: { id: secondFixture.batchId },
    });

    expect(secondBatch.status).toBe("APPROVED");

    const secondOperations = await prisma.rewardPayoutOperation.findMany({
      where: {
        batchId: secondFixture.batchId,
      },
    });

    expect(secondOperations).toHaveLength(0);
  });
});
