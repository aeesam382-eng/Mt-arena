-- MT ARENA Phase 2: community membership and community-scoped player profiles.
-- This migration is additive. It does not recreate or alter User, OTP, Session, or auth tables.

CREATE TYPE "CommunityMemberRole" AS ENUM ('MEMBER', 'MODERATOR', 'ADMIN');
CREATE TYPE "CommunityMemberStatus" AS ENUM ('ACTIVE', 'PENDING', 'SUSPENDED', 'LEFT');

-- Seed the five supported game communities. All five are enabled; PUBG Mobile is the initial promotional and tournament focus.
INSERT INTO "Game" ("id", "slug", "name", "isEnabled", "createdAt", "updatedAt")
VALUES
  ('game_pubg_mobile', 'pubg-mobile', 'PUBG Mobile', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('game_free_fire', 'free-fire', 'Free Fire', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('game_call_of_duty_mobile', 'call-of-duty-mobile', 'Call of Duty Mobile', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('game_roblox', 'roblox', 'Roblox', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('game_fortnite', 'fortnite', 'Fortnite', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO UPDATE
SET "name" = EXCLUDED."name",
    "isEnabled" = EXCLUDED."isEnabled",
    "updatedAt" = CURRENT_TIMESTAMP;

-- Keep one enabled community record per game. Registration controls are managed separately.
INSERT INTO "Community" ("id", "gameId", "slug", "name", "isEnabled", "createdAt", "updatedAt")
SELECT seed.id, g."id", seed.slug, seed.name, seed.enabled, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES
  ('community_pubg_mobile', 'pubg-mobile', 'PUBG Mobile', true),
  ('community_free_fire', 'free-fire', 'Free Fire', true),
  ('community_call_of_duty_mobile', 'call-of-duty-mobile', 'Call of Duty Mobile', true),
  ('community_roblox', 'roblox', 'Roblox', true),
  ('community_fortnite', 'fortnite', 'Fortnite', true)
) AS seed(id, slug, name, enabled)
JOIN "Game" g ON g."slug" = seed.slug
ON CONFLICT ("gameId", "slug") DO UPDATE
SET "name" = EXCLUDED."name",
    "isEnabled" = EXCLUDED."isEnabled",
    "updatedAt" = CURRENT_TIMESTAMP;

-- Scope existing player profiles to their matching game community before enforcing NOT NULL.
ALTER TABLE "user_game_profiles" ADD COLUMN "community_id" TEXT;

UPDATE "user_game_profiles" p
SET "community_id" = c."id"
FROM "Community" c
WHERE c."slug" = p."game_slug"
  AND c."gameId" = (SELECT g."id" FROM "Game" g WHERE g."slug" = p."game_slug");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "user_game_profiles" WHERE "community_id" IS NULL) THEN
    RAISE EXCEPTION 'Phase 2 stopped: one or more player profiles have no matching community. No profile rows were deleted.';
  END IF;
END
$$;

ALTER TABLE "user_game_profiles" ALTER COLUMN "community_id" SET NOT NULL;
ALTER TABLE "user_game_profiles"
  ADD CONSTRAINT "user_game_profiles_community_id_fkey"
  FOREIGN KEY ("community_id") REFERENCES "Community"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "user_game_profiles_community_id_idx"
  ON "user_game_profiles"("community_id");
CREATE UNIQUE INDEX "user_game_profiles_user_id_community_id_key"
  ON "user_game_profiles"("user_id", "community_id");
CREATE UNIQUE INDEX "user_game_profiles_community_id_player_id_key"
  ON "user_game_profiles"("community_id", "player_id");

-- A member can join a given community only once. Role and status remain independently controlled.
CREATE TABLE "community_members" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "role" "CommunityMemberRole" NOT NULL DEFAULT 'MEMBER',
  "status" "CommunityMemberStatus" NOT NULL DEFAULT 'ACTIVE',
  "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_members_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_members_community_id_fkey"
    FOREIGN KEY ("community_id") REFERENCES "Community"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "community_members_user_id_community_id_key"
  ON "community_members"("user_id", "community_id");
CREATE INDEX "community_members_community_id_status_idx"
  ON "community_members"("community_id", "status");
CREATE INDEX "community_members_user_id_status_idx"
  ON "community_members"("user_id", "status");
