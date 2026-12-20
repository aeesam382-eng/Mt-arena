-- Backfill PUBG Mobile memberships for accounts that existed before Phase 2.
-- Additive and rerunnable: never updates or deletes existing users or memberships.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "Community"
    WHERE "slug" = 'pubg-mobile'
      AND "isEnabled" = true
  ) THEN
    RAISE EXCEPTION 'Cannot backfill PUBG memberships: enabled PUBG Mobile community is missing';
  END IF;
END
$$;

INSERT INTO "community_members" (
  "id",
  "user_id",
  "community_id",
  "role",
  "status",
  "joined_at"
)
SELECT
  'legacy_pubg_' || md5(u."id"),
  u."id",
  c."id",
  'MEMBER'::"CommunityMemberRole",
  'ACTIVE'::"CommunityMemberStatus",
  CURRENT_TIMESTAMP
FROM "User" u
CROSS JOIN "Community" c
WHERE c."slug" = 'pubg-mobile'
  AND c."isEnabled" = true
  AND NOT EXISTS (
    SELECT 1
    FROM "community_members" cm
    WHERE cm."user_id" = u."id"
      AND cm."community_id" = c."id"
  )
ON CONFLICT ("user_id", "community_id") DO NOTHING;
