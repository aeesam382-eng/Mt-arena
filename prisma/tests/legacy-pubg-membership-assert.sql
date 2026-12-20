DO $$
DECLARE
  pubg_id TEXT;
  legacy_count INTEGER;
  existing_count INTEGER;
  existing_role "CommunityMemberRole";
  existing_status "CommunityMemberStatus";
  existing_joined TIMESTAMP(3);
BEGIN
  SELECT "id" INTO pubg_id
  FROM "Community"
  WHERE "slug" = 'pubg-mobile'
    AND "isEnabled" = true;

  IF pubg_id IS NULL THEN
    RAISE EXCEPTION 'CI assertion failed: enabled PUBG Mobile community is missing';
  END IF;

  SELECT count(*) INTO legacy_count
  FROM "community_members"
  WHERE "user_id" = 'ci_legacy_pubg_no_membership'
    AND "community_id" = pubg_id
    AND "role" = 'MEMBER'
    AND "status" = 'ACTIVE';

  IF legacy_count <> 1 THEN
    RAISE EXCEPTION
      'CI assertion failed: expected exactly one ACTIVE PUBG membership for legacy account, got %',
      legacy_count;
  END IF;

  SELECT
    count(*),
    max("role"::text)::"CommunityMemberRole",
    max("status"::text)::"CommunityMemberStatus",
    max("joined_at")
  INTO
    existing_count,
    existing_role,
    existing_status,
    existing_joined
  FROM "community_members"
  WHERE "user_id" = 'ci_legacy_pubg_existing_membership'
    AND "community_id" = pubg_id;

  IF existing_count <> 1
     OR existing_role <> 'MODERATOR'
     OR existing_status <> 'PENDING'
     OR existing_joined <> TIMESTAMP '2026-01-02 03:04:05' THEN
    RAISE EXCEPTION
      'CI assertion failed: existing membership was modified or duplicated';
  END IF;

  RAISE NOTICE
    'PASS: legacy account received exactly one ACTIVE PUBG membership; pre-existing membership remained unchanged.';
END
$$;
