-- MT ARENA: add the Reflex Mobile game community.
-- This migration is additive. Existing games, communities, memberships, and profiles are preserved.

INSERT INTO "Game" ("id", "slug", "name", "isEnabled", "createdAt", "updatedAt")
VALUES ('game_reflex_mobile', 'reflex-mobile', 'Reflex Mobile', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "Community" ("id", "gameId", "slug", "name", "isEnabled", "createdAt", "updatedAt")
SELECT 'community_reflex_mobile', g."id", 'reflex-mobile', 'Reflex Mobile', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Game" g
WHERE g."slug" = 'reflex-mobile'
ON CONFLICT ("gameId", "slug") DO NOTHING;
