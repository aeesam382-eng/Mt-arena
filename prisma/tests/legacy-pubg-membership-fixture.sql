-- CI ONLY: isolated legacy-account fixtures for the PUBG membership backfill.
-- This file lives outside prisma/migrations and must only run on the disposable CI database.

INSERT INTO "User" ("id", "email", "displayName", "updatedAt")
VALUES
  (
    'ci_legacy_pubg_no_membership',
    'ci-legacy-pubg-no-membership@example.invalid',
    'CI Legacy PUBG User',
    CURRENT_TIMESTAMP
  ),
  (
    'ci_legacy_pubg_existing_membership',
    'ci-legacy-pubg-existing-membership@example.invalid',
    'CI Existing PUBG Member',
    CURRENT_TIMESTAMP
  )
ON CONFLICT ("id") DO NOTHING;

-- Preserve a pre-existing membership with non-default values.
INSERT INTO "community_members" (
  "id",
  "user_id",
  "community_id",
  "role",
  "status",
  "joined_at"
)
SELECT
  'ci_existing_pubg_membership',
  'ci_legacy_pubg_existing_membership',
  c."id",
  'MODERATOR'::"CommunityMemberRole",
  'PENDING'::"CommunityMemberStatus",
  TIMESTAMP '2026-01-02 03:04:05'
FROM "Community" c
WHERE c."slug" = 'pubg-mobile'
ON CONFLICT ("user_id", "community_id") DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "community_members" cm
    JOIN "Community" c ON c."id" = cm."community_id"
    WHERE cm."user_id" = 'ci_legacy_pubg_no_membership'
      AND c."slug" = 'pubg-mobile'
  ) THEN
    RAISE EXCEPTION 'CI fixture invalid: legacy account already has PUBG membership';
  END IF;
END
$$;
