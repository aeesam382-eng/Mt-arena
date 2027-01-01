import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
parseChampionReward,
CHAMPION_REWARD_POLICY_INVALID,
} from "./champion-reward-policy";

type CreateChampionPayoutInput = {
tournamentId: string;
actorUserId: string;
};

const PROGRESSING_STATUSES = new Set([
"PREPARED",
"APPROVED",
"PROCESSING",
"PAID",
]);

function requireScopeText(value: string, code: string): string {
if (typeof value !== "string" || value.trim().length === 0) {
throw new Error(code);
}
return value.trim();
}

function isJsonObject(value: Prisma.JsonValue | null): value is Prisma.JsonObject {
return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasMatchingSource(
metadata: Prisma.JsonValue | null,
source: {
tournamentId: string;
resultId: string;
snapshotId: string;
snapshotPolicyVersion: string;
snapshotFrozenAt: string;
},
): boolean {
if (!isJsonObject(metadata)) return false;
return (
metadata.sourceType === "TOURNAMENT_CHAMPION" &&
metadata.sourceTournamentId === source.tournamentId &&
metadata.sourceResultId === source.resultId &&
metadata.sourceSnapshotId === source.snapshotId &&
metadata.sourceSnapshotPolicyVersion === source.snapshotPolicyVersion &&
metadata.sourceSnapshotFrozenAt === source.snapshotFrozenAt
);
}

export async function createChampionPayout(input: CreateChampionPayoutInput) {
const tournamentId = requireScopeText(
input.tournamentId,
"CHAMPION_PAYOUT_TOURNAMENT_NOT_FOUND",
);
const actorUserId = requireScopeText(
input.actorUserId,
"CHAMPION_PAYOUT_ACTOR_INVALID",
);

return prisma.$transaction(
async (transaction) => {
const locked = await transaction.$queryRaw<Array<{ id: string }>>`
SELECT "id"
FROM "Tournament"
WHERE "id" = ${tournamentId}
FOR UPDATE
`;
if (locked.length !== 1) {
throw new Error("CHAMPION_PAYOUT_TOURNAMENT_NOT_FOUND");
}

const tournament = await transaction.tournament.findUnique({
where: { id: tournamentId },
select: { id: true, communityId: true },
});
if (!tournament) {
throw new Error("CHAMPION_PAYOUT_TOURNAMENT_NOT_FOUND");
}

const champion = await transaction.tournamentChampion.findUnique({
where: { tournamentId },
select: { resultId: true, winnerEntryId: true },
});
if (!champion) {
throw new Error("CHAMPION_PAYOUT_CHAMPION_NOT_FOUND");
}

const snapshot = await transaction.tournamentRewardSnapshot.findUnique({
where: { tournamentId },
select: {
id: true,
policyVersion: true,
announcedRewards: true,
frozenAt: true,
},
});
if (!snapshot) {
throw new Error("CHAMPION_PAYOUT_SNAPSHOT_NOT_FOUND");
}

const reward = parseChampionReward(snapshot.announcedRewards);
if (reward === CHAMPION_REWARD_POLICY_INVALID) {
throw new Error("CHAMPION_PAYOUT_POLICY_INVALID");
}

const captains = await transaction.tournamentEntryMember.findMany({
where: {
tournamentId,
entryId: champion.winnerEntryId,
role: "CAPTAIN",
status: "ACCEPTED",
},
select: { userId: true },
orderBy: { id: "asc" },
take: 2,
});
if (captains.length !== 1) {
throw new Error("CHAMPION_PAYOUT_CAPTAIN_NOT_FOUND");
}

const source = {
tournamentId,
resultId: champion.resultId,
snapshotId: snapshot.id,
snapshotPolicyVersion: snapshot.policyVersion,
snapshotFrozenAt: snapshot.frozenAt.toISOString(),
};
const batchKey = `tournament-champion:${tournamentId}`;
const idempotencyKey = `tournament-champion:${tournamentId}:champion`;

const [existingBatch, existingItem] = await Promise.all([
transaction.rewardPayoutBatch.findUnique({
where: { batchKey },
include: { items: { orderBy: { id: "asc" } } },
}),
transaction.rewardPayoutItem.findUnique({
where: { idempotencyKey },
}),
]);

if (existingBatch || existingItem) {
const item = existingItem;
const expectedAmount = new Prisma.Decimal(reward.amount);
const matches =
existingBatch !== null &&
item !== null &&
existingBatch.items.length === 1 &&
existingBatch.items[0].id === item.id &&
item.batchId === existingBatch.id &&
existingBatch.batchKey === batchKey &&
existingBatch.status === item.status &&
PROGRESSING_STATUSES.has(existingBatch.status) &&
existingBatch.assetType === reward.assetType &&
item.userId === captains[0].userId &&
item.communityId === tournament.communityId &&
item.assetType === reward.assetType &&
item.amount.equals(expectedAmount) &&
item.currencyCode === reward.currencyCode &&
item.gameCurrencyName === reward.gameCurrencyName &&
hasMatchingSource(item.metadata, source);

if (!matches) {
throw new Error("CHAMPION_PAYOUT_CONFLICT");
}

return { batch: existingBatch, item };
}

const batch = await transaction.rewardPayoutBatch.create({
data: {
batchKey,
status: "PREPARED",
preparedById: actorUserId,
assetType: reward.assetType,
},
});

const item = await transaction.rewardPayoutItem.create({
data: {
batchId: batch.id,
userId: captains[0].userId,
communityId: tournament.communityId,
assetType: reward.assetType,
amount: new Prisma.Decimal(reward.amount),
currencyCode: reward.currencyCode,
gameCurrencyName: reward.gameCurrencyName,
status: "PREPARED",
idempotencyKey,
preparedById: actorUserId,
metadata: {
sourceType: "TOURNAMENT_CHAMPION",
sourceTournamentId: source.tournamentId,
sourceResultId: source.resultId,
sourceSnapshotId: source.snapshotId,
sourceSnapshotPolicyVersion: source.snapshotPolicyVersion,
sourceSnapshotFrozenAt: source.snapshotFrozenAt,
},
},
});

return { batch, item };
},
{ isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
);
}
