-- CreateEnum
CREATE TYPE "TournamentMatchResultStatus" AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED', 'CORRECTED');

CREATE TYPE "TournamentMatchResolutionType" AS ENUM ('NORMAL', 'WALKOVER', 'DISQUALIFICATION');

-- Create the composite key required by the TournamentMatch relation in the current Prisma schema.
CREATE UNIQUE INDEX "TournamentMatch_id_tournamentId_key"
  ON "TournamentMatch"("id", "tournamentId");

-- CreateTable
CREATE TABLE "tournament_match_results" (
  "id" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "matchId" TEXT NOT NULL,
  "status" "TournamentMatchResultStatus" NOT NULL DEFAULT 'PROPOSED',
  "resolutionType" "TournamentMatchResolutionType" NOT NULL,
  "winnerEntryId" TEXT NOT NULL,
  "entryAPoints" INTEGER,
  "entryBPoints" INTEGER,
  "evidenceReference" TEXT,
  "submittedByUserId" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedByUserId" TEXT,
  "decidedAt" TIMESTAMP(3),
  "rejectionReason" TEXT,
  "correctionReason" TEXT,
  "supersedesResultId" TEXT,
  "activeApprovalKey" VARCHAR(16),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "tournament_match_results_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tournament_match_results_active_approval_check"
    CHECK (
      ("status" = 'APPROVED' AND "activeApprovalKey" = 'ACTIVE')
      OR
      ("status" <> 'APPROVED' AND "activeApprovalKey" IS NULL)
    ),
  CONSTRAINT "tournament_match_results_tournamentId_fkey"
    FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_match_results_matchId_tournamentId_fkey"
    FOREIGN KEY ("matchId", "tournamentId")
    REFERENCES "TournamentMatch"("id", "tournamentId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_match_results_winnerEntryId_tournamentId_fkey"
    FOREIGN KEY ("winnerEntryId", "tournamentId")
    REFERENCES "TournamentEntry"("id", "tournamentId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_match_results_submittedByUserId_fkey"
    FOREIGN KEY ("submittedByUserId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_match_results_decidedByUserId_fkey"
    FOREIGN KEY ("decidedByUserId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_match_results_supersedesResultId_fkey"
    FOREIGN KEY ("supersedesResultId") REFERENCES "tournament_match_results"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Unique constraints and indexes: TournamentMatchResult
CREATE UNIQUE INDEX "tournament_match_results_id_tournamentId_key"
  ON "tournament_match_results"("id", "tournamentId");

CREATE UNIQUE INDEX "tournament_match_results_matchId_activeApprovalKey_key"
  ON "tournament_match_results"("matchId", "activeApprovalKey");

CREATE UNIQUE INDEX "tournament_match_results_supersedesResultId_key"
  ON "tournament_match_results"("supersedesResultId");

CREATE INDEX "tournament_match_results_matchId_status_createdAt_idx"
  ON "tournament_match_results"("matchId", "status", "createdAt");

CREATE INDEX "tournament_match_results_tournamentId_status_createdAt_idx"
  ON "tournament_match_results"("tournamentId", "status", "createdAt");

CREATE INDEX "tournament_match_results_winnerEntryId_tournamentId_idx"
  ON "tournament_match_results"("winnerEntryId", "tournamentId");

CREATE INDEX "tournament_match_results_submittedByUserId_submittedAt_idx"
  ON "tournament_match_results"("submittedByUserId", "submittedAt");

CREATE INDEX "tournament_match_results_decidedByUserId_decidedAt_idx"
  ON "tournament_match_results"("decidedByUserId", "decidedAt");

-- CreateTable
CREATE TABLE "tournament_champions" (
  "id" TEXT NOT NULL,
  "tournamentId" TEXT NOT NULL,
  "resultId" TEXT NOT NULL,
  "winnerEntryId" TEXT NOT NULL,
  "confirmedByUserId" TEXT NOT NULL,
  "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tournament_champions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tournament_champions_tournamentId_fkey"
    FOREIGN KEY ("tournamentId") REFERENCES "Tournament"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_champions_resultId_tournamentId_fkey"
    FOREIGN KEY ("resultId", "tournamentId")
    REFERENCES "tournament_match_results"("id", "tournamentId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_champions_winnerEntryId_tournamentId_fkey"
    FOREIGN KEY ("winnerEntryId", "tournamentId")
    REFERENCES "TournamentEntry"("id", "tournamentId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_champions_confirmedByUserId_fkey"
    FOREIGN KEY ("confirmedByUserId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Unique constraints and indexes: TournamentChampion
CREATE UNIQUE INDEX "tournament_champions_tournamentId_key"
  ON "tournament_champions"("tournamentId");

CREATE UNIQUE INDEX "tournament_champions_resultId_key"
  ON "tournament_champions"("resultId");

CREATE UNIQUE INDEX "tournament_champions_resultId_tournamentId_key"
  ON "tournament_champions"("resultId", "tournamentId");

CREATE INDEX "tournament_champions_winnerEntryId_confirmedAt_idx"
  ON "tournament_champions"("winnerEntryId", "confirmedAt");

CREATE INDEX "tournament_champions_confirmedByUserId_confirmedAt_idx"
  ON "tournament_champions"("confirmedByUserId", "confirmedAt");
