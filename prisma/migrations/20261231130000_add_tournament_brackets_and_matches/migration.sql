-- CreateEnum
CREATE TYPE "TournamentBracketStatus" AS ENUM ('ACTIVE', 'SUPERSEDED');

CREATE TYPE "TournamentMatchStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'BYE');

-- CreateTable
CREATE TABLE "TournamentBracket" (
  "id" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" "TournamentBracketStatus" NOT NULL DEFAULT 'ACTIVE',
  "formatSnapshot" "TournamentFormat" NOT NULL,
  "entryCount" INTEGER NOT NULL,
  "roundCount" INTEGER NOT NULL,
  "seedingMethod" TEXT NOT NULL DEFAULT 'REGISTRATION_ORDER',
  "seedingSnapshot" JSONB NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "generatedByUserId" TEXT NOT NULL,
  "supersededAt" TIMESTAMP(3),
  "supersededByUserId" TEXT,
  "supersessionReason" TEXT,
  "supersededByBracketId" TEXT,
  CONSTRAINT "TournamentBracket_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TournamentBracket_tournamentId_fkey"
    FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TournamentBracket_generatedByUserId_fkey"
    FOREIGN KEY ("generatedByUserId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TournamentBracket_supersededByUserId_fkey"
    FOREIGN KEY ("supersededByUserId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "TournamentMatch" (
  "id" TEXT NOT NULL,
  "bracketId" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "roundNumber" INTEGER NOT NULL,
  "matchNumber" INTEGER NOT NULL,
  "entryAId" TEXT,
  "entryBId" TEXT,
  "winnerEntryId" TEXT,
  "nextMatchId" TEXT,
  "nextSlot" INTEGER,
  "status" "TournamentMatchStatus" NOT NULL DEFAULT 'SCHEDULED',
  "scheduledAt" TIMESTAMP(3),
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "TournamentMatch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TournamentMatch_entryAId_tournamentId_fkey"
    FOREIGN KEY ("entryAId", "tournamentId")
    REFERENCES "TournamentEntry"("id", "tournamentId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TournamentMatch_entryBId_tournamentId_fkey"
    FOREIGN KEY ("entryBId", "tournamentId")
    REFERENCES "TournamentEntry"("id", "tournamentId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TournamentMatch_winnerEntryId_tournamentId_fkey"
    FOREIGN KEY ("winnerEntryId", "tournamentId")
    REFERENCES "TournamentEntry"("id", "tournamentId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "TournamentMatch_winner_must_be_match_entry_check"
    CHECK (
      "winnerEntryId" IS NULL
      OR "winnerEntryId" IS NOT DISTINCT FROM "entryAId"
      OR "winnerEntryId" IS NOT DISTINCT FROM "entryBId"
    ),
  CONSTRAINT "TournamentMatch_entries_must_differ_check"
    CHECK (
      "entryAId" IS NULL
      OR "entryBId" IS NULL
      OR "entryAId" <> "entryBId"
    ),
  CONSTRAINT "TournamentMatch_next_match_slot_pair_check"
    CHECK (
      ("nextMatchId" IS NULL AND "nextSlot" IS NULL)
      OR ("nextMatchId" IS NOT NULL AND "nextSlot" IS NOT NULL)
    )
);

-- Unique constraints and indexes: TournamentBracket
CREATE UNIQUE INDEX "TournamentBracket_tournamentId_version_key"
  ON "TournamentBracket"("tournamentId", "version");

CREATE UNIQUE INDEX "TournamentBracket_id_tournamentId_key"
  ON "TournamentBracket"("id", "tournamentId");

CREATE INDEX "TournamentBracket_tournamentId_status_idx"
  ON "TournamentBracket"("tournamentId", "status");

CREATE INDEX "TournamentBracket_status_generatedAt_idx"
  ON "TournamentBracket"("status", "generatedAt");

CREATE UNIQUE INDEX "TournamentBracket_one_active_per_tournament_key"
  ON "TournamentBracket"("tournamentId")
  WHERE "status" = 'ACTIVE';

-- Unique constraints and indexes: TournamentMatch
CREATE UNIQUE INDEX "TournamentMatch_bracketId_roundNumber_matchNumber_key"
  ON "TournamentMatch"("bracketId", "roundNumber", "matchNumber");

CREATE UNIQUE INDEX "TournamentMatch_id_bracketId_key"
  ON "TournamentMatch"("id", "bracketId");

CREATE INDEX "TournamentMatch_tournamentId_status_idx"
  ON "TournamentMatch"("tournamentId", "status");

CREATE INDEX "TournamentMatch_bracketId_roundNumber_status_idx"
  ON "TournamentMatch"("bracketId", "roundNumber", "status");

CREATE INDEX "TournamentMatch_entryAId_tournamentId_idx"
  ON "TournamentMatch"("entryAId", "tournamentId");

CREATE INDEX "TournamentMatch_entryBId_tournamentId_idx"
  ON "TournamentMatch"("entryBId", "tournamentId");

CREATE INDEX "TournamentMatch_winnerEntryId_tournamentId_idx"
  ON "TournamentMatch"("winnerEntryId", "tournamentId");

CREATE INDEX "TournamentMatch_nextMatchId_bracketId_idx"
  ON "TournamentMatch"("nextMatchId", "bracketId");

-- Add composite foreign keys after referenced unique indexes exist.
ALTER TABLE "TournamentBracket"
  ADD CONSTRAINT "TournamentBracket_supersededByBracketId_tournamentId_fkey"
  FOREIGN KEY ("supersededByBracketId", "tournamentId")
  REFERENCES "TournamentBracket"("id", "tournamentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TournamentMatch"
  ADD CONSTRAINT "TournamentMatch_bracketId_tournamentId_fkey"
  FOREIGN KEY ("bracketId", "tournamentId")
  REFERENCES "TournamentBracket"("id", "tournamentId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "TournamentMatch"
  ADD CONSTRAINT "TournamentMatch_nextMatchId_bracketId_fkey"
  FOREIGN KEY ("nextMatchId", "bracketId")
  REFERENCES "TournamentMatch"("id", "bracketId")
  ON DELETE RESTRICT ON UPDATE CASCADE;
