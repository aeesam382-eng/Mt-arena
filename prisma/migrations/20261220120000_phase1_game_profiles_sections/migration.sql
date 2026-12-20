-- MT ARENA Phase 1
-- Move player identifiers into game-scoped profiles and add database-driven section states.
-- The User, EmailOtp, and Session tables are not dropped or recreated.
-- Existing PlayerGameProfile rows are copied into the new columns before legacy columns are removed.

-- 1) Ensure the legacy PUBG IDs are safe to migrate.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "gamePlayerId" IS NOT NULL
      AND btrim("gamePlayerId") <> ''
      AND "gamePlayerId" !~ '^[0-9]{5,20}$'
  ) THEN
    RAISE EXCEPTION 'Phase 1 stopped: legacy PUBG IDs must contain 5 to 20 digits. Correct the affected records before retrying.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "User"
    WHERE "gamePlayerId" IS NOT NULL AND btrim("gamePlayerId") <> ''
    GROUP BY "gamePlayerId"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Phase 1 stopped: duplicate legacy PUBG IDs exist in User.gamePlayerId. Resolve duplicates before retrying.';
  END IF;
END
$$;

-- 2) Ensure the PUBG Mobile game row exists without replacing an existing row.
INSERT INTO "Game" ("id", "slug", "name", "isEnabled", "createdAt", "updatedAt")
VALUES ('game_pubg_mobile', 'pubg-mobile', 'PUBG Mobile', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

-- 3) Validate existing PUBG profiles and check conflicts before copying User IDs.
DO $$
DECLARE
  pubg_game_id TEXT;
BEGIN
  SELECT "id" INTO pubg_game_id FROM "Game" WHERE "slug" = 'pubg-mobile';

  IF EXISTS (
    SELECT 1
    FROM "PlayerGameProfile"
    WHERE "gameId" = pubg_game_id
      AND ("gamePlayerId" !~ '^[0-9]{5,20}$' OR btrim("gamePlayerId") = '')
  ) THEN
    RAISE EXCEPTION 'Phase 1 stopped: an existing PUBG profile has an invalid player ID. Correct it before retrying.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "User" u
    JOIN "PlayerGameProfile" p
      ON p."userId" = u."id"
     AND p."gameId" = pubg_game_id
    WHERE u."gamePlayerId" IS NOT NULL
      AND btrim(u."gamePlayerId") <> ''
      AND p."gamePlayerId" <> u."gamePlayerId"
  ) THEN
    RAISE EXCEPTION 'Phase 1 stopped: a User PUBG ID conflicts with that account existing game profile. Resolve the conflict before retrying.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "User" u
    JOIN "PlayerGameProfile" p
      ON p."gameId" = pubg_game_id
     AND p."gamePlayerId" = u."gamePlayerId"
     AND p."userId" <> u."id"
    WHERE u."gamePlayerId" IS NOT NULL
      AND btrim(u."gamePlayerId") <> ''
  ) THEN
    RAISE EXCEPTION 'Phase 1 stopped: a legacy PUBG ID is already assigned to a different profile. Resolve the duplicate before retrying.';
  END IF;
END
$$;

-- 4) Copy legacy User PUBG IDs into PlayerGameProfile before removing the old column.
INSERT INTO "PlayerGameProfile"
  ("id", "userId", "gameId", "gamePlayerId", "inGameName", "isVerified", "createdAt", "updatedAt")
SELECT
  'legacy_pubg_' || u."id",
  u."id",
  g."id",
  u."gamePlayerId",
  NULL,
  false,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "User" u
JOIN "Game" g ON g."slug" = 'pubg-mobile'
WHERE u."gamePlayerId" IS NOT NULL
  AND btrim(u."gamePlayerId") <> ''
  AND NOT EXISTS (
    SELECT 1
    FROM "PlayerGameProfile" p
    WHERE p."userId" = u."id"
      AND p."gameId" = g."id"
  );

-- 5) Add the target game-slug/player-id columns and copy every existing profile row.
ALTER TABLE "PlayerGameProfile"
  ADD COLUMN "game_slug" TEXT,
  ADD COLUMN "player_id" TEXT,
  ADD COLUMN "in_game_name" TEXT,
  ADD COLUMN "is_verified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "PlayerGameProfile" p
SET
  "game_slug" = g."slug",
  "player_id" = p."gamePlayerId",
  "in_game_name" = p."inGameName",
  "is_verified" = p."isVerified",
  "created_at" = p."createdAt",
  "updated_at" = p."updatedAt"
FROM "Game" g
WHERE p."gameId" = g."id";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "PlayerGameProfile"
    WHERE "game_slug" IS NULL OR "player_id" IS NULL
  ) THEN
    RAISE EXCEPTION 'Phase 1 stopped: an existing player profile could not be copied completely. No legacy profile columns were removed.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "PlayerGameProfile"
    WHERE "game_slug" = 'pubg-mobile'
      AND ("player_id" !~ '^[0-9]{5,20}$' OR btrim("player_id") = '')
  ) THEN
    RAISE EXCEPTION 'Phase 1 stopped: a copied PUBG profile ID is not 5 to 20 digits. No legacy profile columns were removed.';
  END IF;
END
$$;

-- 6) Replace the old gameId relation with a relation to the unique Game.slug.
ALTER TABLE "PlayerGameProfile"
  DROP CONSTRAINT "PlayerGameProfile_gameId_fkey";

DROP INDEX "PlayerGameProfile_userId_gameId_key";
DROP INDEX "PlayerGameProfile_gameId_gamePlayerId_key";
DROP INDEX "PlayerGameProfile_gameId_isVerified_idx";

ALTER TABLE "PlayerGameProfile"
  DROP COLUMN "gameId",
  DROP COLUMN "gamePlayerId",
  DROP COLUMN "inGameName",
  DROP COLUMN "isVerified",
  DROP COLUMN "createdAt",
  DROP COLUMN "updatedAt";

ALTER TABLE "PlayerGameProfile" RENAME TO "user_game_profiles";
ALTER TABLE "user_game_profiles" RENAME COLUMN "userId" TO "user_id";
ALTER TABLE "user_game_profiles" ALTER COLUMN "game_slug" SET NOT NULL;
ALTER TABLE "user_game_profiles" ALTER COLUMN "player_id" SET NOT NULL;

ALTER TABLE "user_game_profiles"
  ADD CONSTRAINT "user_game_profiles_game_slug_fkey"
  FOREIGN KEY ("game_slug") REFERENCES "Game"("slug")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "user_game_profiles"
  RENAME CONSTRAINT "PlayerGameProfile_pkey" TO "user_game_profiles_pkey";

ALTER TABLE "user_game_profiles"
  RENAME CONSTRAINT "PlayerGameProfile_userId_fkey" TO "user_game_profiles_user_id_fkey";

CREATE UNIQUE INDEX "user_game_profiles_user_id_game_slug_key"
  ON "user_game_profiles"("user_id", "game_slug");

CREATE UNIQUE INDEX "user_game_profiles_game_slug_player_id_key"
  ON "user_game_profiles"("game_slug", "player_id");

CREATE INDEX "user_game_profiles_game_slug_is_verified_idx"
  ON "user_game_profiles"("game_slug", "is_verified");

-- 7) Remove the legacy User column only after its values have been copied and checked.
ALTER TABLE "User" DROP COLUMN "gamePlayerId";

-- 8) Add database-driven section status configuration.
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

CREATE UNIQUE INDEX "sections_config_section_key_key"
  ON "sections_config"("section_key");
