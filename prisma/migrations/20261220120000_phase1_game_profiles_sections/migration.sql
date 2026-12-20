-- Phase 1: normalize player identities and add runtime section controls.
-- Preserve account, OTP, session, and existing player-profile records.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "User"
    WHERE "gamePlayerId" IS NOT NULL AND btrim("gamePlayerId") <> ''
    GROUP BY "gamePlayerId" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Phase 1 migration stopped: duplicate legacy PUBG player IDs exist in User.gamePlayerId. Resolve duplicates before retrying.';
  END IF;
END $$;

INSERT INTO "Game" ("id", "slug", "name", "isEnabled", "createdAt", "updatedAt")
VALUES ('game_pubg_mobile', 'pubg-mobile', 'PUBG Mobile', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

ALTER TABLE "PlayerGameProfile" ADD COLUMN "game_slug" TEXT;
ALTER TABLE "PlayerGameProfile" ADD COLUMN "player_id" TEXT;
ALTER TABLE "PlayerGameProfile" ADD COLUMN "in_game_name" TEXT;
ALTER TABLE "PlayerGameProfile" ADD COLUMN "is_verified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "PlayerGameProfile" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "PlayerGameProfile" ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "PlayerGameProfile" p
SET "game_slug" = g."slug", "player_id" = p."gamePlayerId",
    "in_game_name" = p."inGameName", "is_verified" = p."isVerified",
    "created_at" = p."createdAt", "updated_at" = p."updatedAt"
FROM "Game" g WHERE p."gameId" = g."id";

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "PlayerGameProfile" WHERE "game_slug" IS NULL OR "player_id" IS NULL) THEN
    RAISE EXCEPTION 'Phase 1 migration stopped: an existing player profile could not be mapped to a game slug/player ID.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "PlayerGameProfile" p
    JOIN "User" u ON u."id" = p."userId"
    WHERE u."gamePlayerId" IS NOT NULL AND btrim(u."gamePlayerId") <> ''
      AND p."game_slug" = 'pubg-mobile' AND p."player_id" <> u."gamePlayerId'
  ) THEN
    RAISE EXCEPTION 'Phase 1 migration stopped: a legacy PUBG ID conflicts with an existing player profile for the same account.';
  END IF;
END $$;

INSERT INTO "PlayerGameProfile" ("id", "userId", "gameId", "gamePlayerId", "inGameName", "isVerified", "createdAt", "updatedAt", "game_slug", "player_id", "in_game_name", "is_verified", "created_at", "updated_at")
SELECT 'legacy_pubg_' || u."id", u."id", g."id", u."gamePlayerId", NULL, false,
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, g."slug", u."gamePlayerId", NULL, false,
       CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User" u CROSS JOIN "Game" g
WHERE g."slug" = 'pubg-mobile'
  AND u."gamePlayerId" IS NOT NULL AND btrim(u."gamePlayerId") <> ''
  AND NOT EXISTS (
    SELECT 1 FROM "PlayerGameProfile" p
    WHERE p."userId" = u."id" AND p."game_slug" = g."slug"
  );

ALTER TABLE "PlayerGameProfile" DROP CONSTRAINT "PlayerGameProfile_gameId_fkey";
DROP INDEX "PlayerGameProfile_userId_gameId_key";
DROP INDEX "PlayerGameProfile_gameId_gamePlayerId_key";
DROP INDEX "PlayerGameProfile_gameId_isVerified_idx";
ALTER TABLE "PlayerGameProfile" DROP COLUMN "gameId";
ALTER TABLE "PlayerGameProfile" DROP COLUMN "gamePlayerId";
ALTER TABLE "PlayerGameProfile" DROP COLUMN "inGameName";
ALTER TABLE "PlayerGameProfile" DROP COLUMN "isVerified";
ALTER TABLE "PlayerGameProfile" DROP COLUMN "createdAt";
ALTER TABLE "PlayerGameProfile" DROP COLUMN "updatedAt";
ALTER TABLE "PlayerGameProfile" RENAME TO "user_game_profiles";
ALTER TABLE "user_game_profiles" RENAME COLUMN "userId" TO "user_id";
ALTER TABLE "user_game_profiles" ALTER COLUMN "game_slug" SET NOT NULL;
ALTER TABLE "user_game_profiles" ALTER COLUMN "player_id" SET NOT NULL;
ALTER TABLE "user_game_profiles" ADD CONSTRAINT "user_game_profiles_game_slug_fkey"
  FOREIGN KEY ("game_slug") REFERENCES "Game"("slug") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_game_profiles" RENAME CONSTRAINT "PlayerGameProfile_pkey" TO "user_game_profiles_pkey";
ALTER TABLE "user_game_profiles" RENAME CONSTRAINT "PlayerGameProfile_userId_fkey" TO "user_game_profiles_user_id_fkey";
CREATE UNIQUE INDEX "user_game_profiles_user_id_game_slug_key" ON "user_game_profiles"("user_id", "game_slug");
CREATE UNIQUE INDEX "user_game_profiles_game_slug_player_id_key" ON "user_game_profiles"("game_slug", "player_id");
CREATE INDEX "user_game_profiles_game_slug_is_verified_idx" ON "user_game_profiles"("game_slug", "is_verified");

ALTER TABLE "User" DROP COLUMN "gamePlayerId";

CREATE TYPE "SectionStatus" AS ENUM ('ACTIVE', 'COMING_SOON', 'MAINTENANCE');
CREATE TABLE "sections_config" (
  "id" TEXT NOT NULL,
  "section_key" TEXT NOT NULL,
  "status" "SectionStatus" NOT NULL DEFAULT 'COMING_SOON',
  "message" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "sections_config_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "sections_config_section_key_key" ON "sections_config"("section_key");
