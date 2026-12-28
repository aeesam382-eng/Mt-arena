-- Owner-controlled payout integrity, points wallets, and immutable payout evidence.
-- Additive migration; apply only to a disposable CI database after explicit approval.
-- No transaction wrapper: the migration runner owns transaction boundaries.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "reward_payout_items"
    GROUP BY "batch_id"
    HAVING COUNT(DISTINCT "asset_type") > 1
  ) THEN
    RAISE EXCEPTION 'Cannot migrate: reward payout batches contain mixed asset types';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "reward_ledger"
    WHERE "asset_type" = 'POINTS'
    GROUP BY "user_id", "community_id"
    HAVING SUM("amount") < 0
  ) THEN
    RAISE EXCEPTION 'Cannot migrate: a user/community POINTS ledger balance is negative';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "reward_ledger" rl
    JOIN "reward_payout_items" rpi ON rpi."id" = rl."reward_payout_item_id"
    WHERE rl."reward_payout_item_id" IS NOT NULL
      AND (rl."user_id" <> rpi."user_id" OR rl."community_id" <> rpi."community_id")
  ) THEN
    RAISE EXCEPTION 'Cannot migrate: reward ledger and payout item user/community identities conflict';
  END IF;
END;
$$;

CREATE TYPE "RewardPayoutOperationKind" AS ENUM ('PAYOUT', 'REVERSAL');
CREATE TYPE "RewardPayoutOperationStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');
CREATE TYPE "RewardExternalTransferState" AS ENUM ('NOT_REQUIRED', 'NOT_STARTED', 'STARTED', 'UNKNOWN', 'NO_TRANSFER_CONFIRMED', 'COMPLETED');
CREATE TYPE "RewardPayoutProofKind" AS ENUM ('PAYOUT', 'REFUND');
CREATE TYPE "RewardLedgerPayoutEntryKind" AS ENUM ('PAYOUT', 'REVERSAL');

-- Extend the schema-defined batch and ledger fields.
ALTER TABLE "reward_payout_batches"
  ADD COLUMN "asset_type" "RewardAssetType";

ALTER TABLE "reward_ledger"
  ADD COLUMN "wallet_id" TEXT,
  ADD COLUMN "payout_operation_id" TEXT,
  ADD COLUMN "payout_entry_kind" "RewardLedgerPayoutEntryKind";

-- Backfill only non-empty, homogeneous batches; empty batches intentionally remain NULL.
UPDATE "reward_payout_batches" b
SET "asset_type" = x."asset_type"
FROM (
  SELECT "batch_id", MIN("asset_type"::TEXT)::"RewardAssetType" AS "asset_type"
  FROM "reward_payout_items"
  GROUP BY "batch_id"
  HAVING COUNT(DISTINCT "asset_type") = 1
) x
WHERE b."id" = x."batch_id";

CREATE TABLE "platform_owners" (
  "singleton" BOOLEAN NOT NULL DEFAULT true,
  "user_id" TEXT NOT NULL,
  "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_owners_pkey" PRIMARY KEY ("singleton"),
  CONSTRAINT "platform_owners_user_id_key" UNIQUE ("user_id"),
  CONSTRAINT "platform_owners_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "platform_owners_singleton_check" CHECK ("singleton" = true)
);

CREATE TABLE "platform_owner_audits" (
  "id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "actor_user_id" TEXT,
  "previous_owner_user_id" TEXT,
  "new_owner_user_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "source_reference" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "platform_owner_audits_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_owner_audits_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "platform_owner_audits_previous_owner_user_id_fkey" FOREIGN KEY ("previous_owner_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "platform_owner_audits_new_owner_user_id_fkey" FOREIGN KEY ("new_owner_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "platform_owner_audits_created_at_idx" ON "platform_owner_audits"("created_at");
CREATE INDEX "platform_owner_audits_action_created_at_idx" ON "platform_owner_audits"("action", "created_at");

CREATE TABLE "community_points_wallets" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_points_wallets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_points_wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "community_points_wallets_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "community_points_wallets_user_id_community_id_key" UNIQUE ("user_id", "community_id"),
  CONSTRAINT "community_points_wallets_id_user_id_community_id_key" UNIQUE ("id", "user_id", "community_id")
);

CREATE TABLE "reward_payout_operations" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "kind" "RewardPayoutOperationKind" NOT NULL,
  "status" "RewardPayoutOperationStatus" NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "intent_fingerprint" TEXT NOT NULL,
  "final_fingerprint" TEXT,
  "reason" TEXT NOT NULL,
  "actor_user_id" TEXT NOT NULL,
  "completed_by_user_id" TEXT,
  "external_transfer_state" "RewardExternalTransferState" NOT NULL,
  "no_transfer_evidence" TEXT,
  "no_transfer_verified_by_id" TEXT,
  "no_transfer_verified_at" TIMESTAMP(3),
  "legacy_review_reference" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "completed_at" TIMESTAMP(3),
  CONSTRAINT "reward_payout_operations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_payout_operations_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "reward_payout_operations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "reward_payout_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_operations_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_operations_completed_by_user_id_fkey" FOREIGN KEY ("completed_by_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_operations_no_transfer_verified_by_id_fkey" FOREIGN KEY ("no_transfer_verified_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "reward_payout_operations_status_created_at_idx" ON "reward_payout_operations"("status", "created_at");

CREATE TABLE "reward_payout_proofs" (
  "id" TEXT NOT NULL,
  "payout_item_id" TEXT NOT NULL,
  "operation_id" TEXT NOT NULL,
  "proof_kind" "RewardPayoutProofKind" NOT NULL,
  "provider" TEXT NOT NULL,
  "asset_type" "RewardAssetType" NOT NULL,
  "currency_code" TEXT,
  "game_currency_name" TEXT,
  "external_reference" TEXT NOT NULL,
  "evidence_reference" TEXT NOT NULL,
  "amount" DECIMAL(18,4) NOT NULL,
  "verified_by_user_id" TEXT NOT NULL,
  "verified_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reward_payout_proofs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_payout_proofs_payout_item_id_fkey" FOREIGN KEY ("payout_item_id") REFERENCES "reward_payout_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_proofs_operation_id_fkey" FOREIGN KEY ("operation_id") REFERENCES "reward_payout_operations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_proofs_verified_by_user_id_fkey" FOREIGN KEY ("verified_by_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_proofs_payout_item_id_proof_kind_key" UNIQUE ("payout_item_id", "proof_kind")
);
CREATE INDEX "reward_payout_proofs_operation_id_proof_kind_idx" ON "reward_payout_proofs"("operation_id", "proof_kind");

-- POINTS wallets are deterministic and are created from existing POINTS ledger identities.
INSERT INTO "community_points_wallets" ("id", "user_id", "community_id")
SELECT DISTINCT 'cpw_' || md5("user_id" || ':' || "community_id"), "user_id", "community_id"
FROM "reward_ledger"
WHERE "asset_type" = 'POINTS'
ON CONFLICT ("user_id", "community_id") DO NOTHING;

ALTER TABLE "reward_ledger" DISABLE TRIGGER "reward_ledger_immutable";
UPDATE "reward_ledger" rl
SET "wallet_id" = w."id"
FROM "community_points_wallets" w
WHERE rl."asset_type" = 'POINTS'
  AND w."user_id" = rl."user_id"
  AND w."community_id" = rl."community_id";
ALTER TABLE "reward_ledger" ENABLE TRIGGER "reward_ledger_immutable";

-- Replace the former one-ledger-row-per-payout-item uniqueness with operation-scoped uniqueness.
DROP INDEX "reward_ledger_reward_payout_item_id_key";
CREATE UNIQUE INDEX "reward_ledger_reward_payout_item_id_payout_entry_kind_operation_key"
  ON "reward_ledger" ("reward_payout_item_id", "payout_entry_kind")
  WHERE "payout_operation_id" IS NOT NULL;

CREATE UNIQUE INDEX "reward_payout_operations_one_active_kind_per_batch_key"
  ON "reward_payout_operations" ("batch_id", "kind")
  WHERE "status" IN ('PROCESSING', 'COMPLETED');

ALTER TABLE "reward_ledger"
  ADD CONSTRAINT "reward_ledger_wallet_identity_fkey"
    FOREIGN KEY ("wallet_id", "user_id", "community_id")
    REFERENCES "community_points_wallets"("id", "user_id", "community_id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "reward_ledger_payout_operation_id_fkey"
    FOREIGN KEY ("payout_operation_id") REFERENCES "reward_payout_operations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "reward_ledger_wallet_asset_check"
    CHECK (("asset_type" = 'POINTS' AND "wallet_id" IS NOT NULL) OR ("asset_type" <> 'POINTS' AND "wallet_id" IS NULL)),
  ADD CONSTRAINT "reward_ledger_operation_entry_pair_check"
    CHECK (("payout_operation_id" IS NULL AND "payout_entry_kind" IS NULL) OR ("payout_operation_id" IS NOT NULL AND "payout_entry_kind" IS NOT NULL));

CREATE OR REPLACE FUNCTION mt_arena_current_platform_owner()
RETURNS TEXT
LANGUAGE SQL
STABLE
AS $$
  SELECT "user_id" FROM "platform_owners" WHERE "singleton" = true
$$;

CREATE OR REPLACE FUNCTION mt_arena_reject_platform_owner_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'platform_owners is immutable; ownership changes require a separately authorized procedure';
END;
$$;

CREATE OR REPLACE FUNCTION mt_arena_guard_initial_platform_owner()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  initial_audit_count INTEGER;
  initial_audit_owner TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM "platform_owners") THEN
    RAISE EXCEPTION 'The initial platform owner can only be inserted into an empty owner table';
  END IF;

  SELECT COUNT(*), MIN("new_owner_user_id")
  INTO initial_audit_count, initial_audit_owner
  FROM "platform_owner_audits"
  WHERE "actor_user_id" IS NULL
    AND "previous_owner_user_id" IS NULL;

  IF initial_audit_count <> 1
     OR initial_audit_owner IS DISTINCT FROM NEW."user_id"
     OR (SELECT COUNT(*) FROM "platform_owner_audits") <> 1 THEN
    RAISE EXCEPTION 'Initial platform owner must match the sole audit with NULL actor and previous owner';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "platform_owners_initial_insert_guard"
BEFORE INSERT ON "platform_owners"
FOR EACH ROW EXECUTE FUNCTION mt_arena_guard_initial_platform_owner();

CREATE TRIGGER "platform_owners_no_update_delete"
BEFORE UPDATE OR DELETE ON "platform_owners"
FOR EACH ROW EXECUTE FUNCTION mt_arena_reject_platform_owner_mutation();

CREATE OR REPLACE FUNCTION mt_arena_guard_platform_owner_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  current_owner TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'platform_owner_audits is append-only';
  END IF;

  SELECT "user_id" INTO current_owner
  FROM "platform_owners" WHERE "singleton" = true;

  IF current_owner IS NULL THEN
    IF NEW."actor_user_id" IS NOT NULL OR NEW."previous_owner_user_id" IS NOT NULL
       OR EXISTS (SELECT 1 FROM "platform_owner_audits") THEN
      RAISE EXCEPTION 'Initial platform owner audit must be the sole audit with NULL actor and previous owner';
    END IF;
  ELSE
    IF NEW."actor_user_id" IS DISTINCT FROM current_owner
       OR NEW."previous_owner_user_id" IS DISTINCT FROM current_owner THEN
      RAISE EXCEPTION 'Platform owner audit actor and previous owner must be the current owner';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "platform_owner_audits_append_only"
BEFORE INSERT OR UPDATE OR DELETE ON "platform_owner_audits"
FOR EACH ROW EXECUTE FUNCTION mt_arena_guard_platform_owner_audit();

CREATE OR REPLACE FUNCTION mt_arena_guard_payout_batch_asset()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  batch_asset "RewardAssetType";
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT "asset_type" INTO batch_asset
    FROM "reward_payout_batches" WHERE "id" = NEW."batch_id"
    FOR UPDATE;

    IF batch_asset IS NULL THEN
      UPDATE "reward_payout_batches"
      SET "asset_type" = NEW."asset_type"
      WHERE "id" = NEW."batch_id";
    ELSIF batch_asset <> NEW."asset_type" THEN
      RAISE EXCEPTION 'All payout items in a batch must use the batch asset type';
    END IF;
  ELSE
    IF NEW."batch_id" <> OLD."batch_id" OR NEW."asset_type" <> OLD."asset_type" THEN
      RAISE EXCEPTION 'Payout item batch and asset type are immutable';
    END IF;
    SELECT "asset_type" INTO batch_asset
    FROM "reward_payout_batches" WHERE "id" = NEW."batch_id"
    FOR UPDATE;
    IF batch_asset IS DISTINCT FROM NEW."asset_type" THEN
      RAISE EXCEPTION 'Payout item asset type must match its batch';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "reward_payout_items_batch_asset_guard"
BEFORE INSERT OR UPDATE OF "batch_id", "asset_type" ON "reward_payout_items"
FOR EACH ROW EXECUTE FUNCTION mt_arena_guard_payout_batch_asset();

CREATE OR REPLACE FUNCTION mt_arena_guard_payout_batch_asset_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "reward_payout_items" WHERE "batch_id" = OLD."id") THEN
    IF NEW."asset_type" IS NULL OR NEW."asset_type" IS DISTINCT FROM OLD."asset_type" THEN
      RAISE EXCEPTION 'A batch asset type cannot be changed or cleared while payout items exist';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "reward_payout_batches_asset_update_guard"
BEFORE UPDATE OF "asset_type" ON "reward_payout_batches"
FOR EACH ROW EXECUTE FUNCTION mt_arena_guard_payout_batch_asset_update();

CREATE OR REPLACE FUNCTION mt_arena_guard_payout_operation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  owner_id TEXT;
BEGIN
  owner_id := mt_arena_current_platform_owner();

  IF TG_OP = 'INSERT' THEN
    IF NEW."status" <> 'PROCESSING'
       OR NEW."external_transfer_state" NOT IN ('NOT_REQUIRED', 'NOT_STARTED')
       OR NEW."final_fingerprint" IS NOT NULL
       OR NEW."completed_at" IS NOT NULL
       OR NEW."completed_by_user_id" IS NOT NULL
       OR NEW."no_transfer_verified_by_id" IS NOT NULL
       OR NEW."no_transfer_verified_at" IS NOT NULL
       OR NEW."no_transfer_evidence" IS NOT NULL
       OR NEW."actor_user_id" IS DISTINCT FROM owner_id THEN
      RAISE EXCEPTION 'Payout operation must begin as owner-authorized PROCESSING with no completion or transfer proof';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Payout operations cannot be deleted';
  END IF;

  IF OLD."status" <> 'PROCESSING' THEN
    RAISE EXCEPTION 'Final payout operations are immutable';
  END IF;

  IF NEW."id" <> OLD."id"
     OR NEW."batch_id" <> OLD."batch_id"
     OR NEW."kind" <> OLD."kind"
     OR NEW."idempotency_key" <> OLD."idempotency_key"
     OR NEW."intent_fingerprint" <> OLD."intent_fingerprint"
     OR NEW."reason" <> OLD."reason"
     OR NEW."actor_user_id" <> OLD."actor_user_id"
     OR NEW."created_at" <> OLD."created_at" THEN
    RAISE EXCEPTION 'Payout operation identity and intent fields are immutable';
  END IF;

  IF OLD."final_fingerprint" IS NOT NULL AND NEW."final_fingerprint" IS DISTINCT FROM OLD."final_fingerprint" THEN
    RAISE EXCEPTION 'final_fingerprint cannot be changed once set';
  END IF;
  IF OLD."completed_at" IS NOT NULL AND NEW."completed_at" IS DISTINCT FROM OLD."completed_at" THEN
    RAISE EXCEPTION 'completed_at cannot be changed once set';
  END IF;
  IF NEW."completed_by_user_id" IS NOT NULL
     AND NEW."completed_by_user_id" IS DISTINCT FROM owner_id THEN
    RAISE EXCEPTION 'completed_by_user_id must be the current platform owner';
  END IF;
  IF NEW."no_transfer_verified_by_id" IS NOT NULL
     AND NEW."no_transfer_verified_by_id" IS DISTINCT FROM owner_id THEN
    RAISE EXCEPTION 'no_transfer_verified_by_id must be the current platform owner';
  END IF;
  IF OLD."completed_by_user_id" IS NOT NULL AND NEW."completed_by_user_id" IS DISTINCT FROM OLD."completed_by_user_id" THEN
    RAISE EXCEPTION 'completed_by_user_id cannot be changed once set';
  END IF;

  IF NEW."external_transfer_state" <> OLD."external_transfer_state" THEN
    IF NOT (
      (OLD."external_transfer_state" = 'NOT_STARTED' AND NEW."external_transfer_state" IN ('STARTED', 'NO_TRANSFER_CONFIRMED'))
      OR (OLD."external_transfer_state" = 'STARTED' AND NEW."external_transfer_state" IN ('UNKNOWN', 'COMPLETED'))
      OR (OLD."external_transfer_state" = 'UNKNOWN' AND NEW."external_transfer_state" IN ('COMPLETED', 'NO_TRANSFER_CONFIRMED'))
    ) THEN
      RAISE EXCEPTION 'Invalid external transfer state transition';
    END IF;
  END IF;

  IF NEW."external_transfer_state" = 'NO_TRANSFER_CONFIRMED' THEN
    IF NEW."no_transfer_evidence" IS NULL OR btrim(NEW."no_transfer_evidence") = ''
       OR NEW."no_transfer_verified_by_id" IS DISTINCT FROM owner_id
       OR NEW."no_transfer_verified_at" IS NULL THEN
      RAISE EXCEPTION 'NO_TRANSFER_CONFIRMED requires evidence verified by the current platform owner';
    END IF;
  ELSIF NEW."no_transfer_evidence" IS NOT NULL
     OR NEW."no_transfer_verified_by_id" IS NOT NULL
     OR NEW."no_transfer_verified_at" IS NOT NULL THEN
    RAISE EXCEPTION 'No-transfer evidence fields are only valid in NO_TRANSFER_CONFIRMED';
  END IF;

  IF NEW."status" = 'COMPLETED' THEN
    IF NEW."external_transfer_state" NOT IN ('COMPLETED', 'NOT_REQUIRED')
       OR NEW."completed_at" IS NULL
       OR NEW."completed_by_user_id" IS DISTINCT FROM owner_id
       OR NEW."final_fingerprint" IS NULL THEN
      RAISE EXCEPTION 'COMPLETED requires a completed/no-transfer-required state, owner, timestamp, and final fingerprint';
    END IF;
  ELSIF NEW."status" IN ('FAILED', 'CANCELLED') THEN
    IF NEW."external_transfer_state" IN ('STARTED', 'UNKNOWN', 'COMPLETED') THEN
      RAISE EXCEPTION 'FAILED/CANCELLED is forbidden while external transfer may have occurred';
    END IF;
    IF NEW."final_fingerprint" IS NOT NULL
       OR NEW."completed_at" IS NOT NULL
       OR NEW."completed_by_user_id" IS NOT NULL THEN
      RAISE EXCEPTION 'FAILED/CANCELLED cannot contain completion fields';
    END IF;
  ELSIF NEW."status" <> 'PROCESSING' THEN
    RAISE EXCEPTION 'Invalid payout operation status transition';
  END IF;

  IF NEW."status" <> 'PROCESSING' AND NEW."status" NOT IN ('COMPLETED', 'FAILED', 'CANCELLED') THEN
    RAISE EXCEPTION 'Only COMPLETED, FAILED, or CANCELLED are terminal operation states';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "reward_payout_operations_guard"
BEFORE INSERT OR UPDATE OR DELETE ON "reward_payout_operations"
FOR EACH ROW EXECUTE FUNCTION mt_arena_guard_payout_operation();

CREATE OR REPLACE FUNCTION mt_arena_guard_payout_proof()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  op "reward_payout_operations"%ROWTYPE;
  item "reward_payout_items"%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Payout proofs are immutable';
  END IF;

  SELECT * INTO op FROM "reward_payout_operations" WHERE "id" = NEW."operation_id";
  SELECT * INTO item FROM "reward_payout_items" WHERE "id" = NEW."payout_item_id";

  IF op."id" IS NULL OR op."status" <> 'PROCESSING'
     OR item."id" IS NULL
     OR item."batch_id" <> op."batch_id"
     OR (op."kind" = 'PAYOUT' AND NEW."proof_kind" <> 'PAYOUT')
     OR (op."kind" = 'REVERSAL' AND NEW."proof_kind" <> 'REFUND')
     OR NEW."asset_type" <> item."asset_type"
     OR NEW."currency_code" IS DISTINCT FROM item."currency_code"
     OR NEW."game_currency_name" IS DISTINCT FROM item."game_currency_name"
     OR NEW."amount" <> item."amount"
     OR NEW."verified_by_user_id" IS DISTINCT FROM mt_arena_current_platform_owner() THEN
    RAISE EXCEPTION 'Payout proof does not match its active owner-authorized operation and payout item';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "reward_payout_proofs_guard"
BEFORE INSERT OR UPDATE OR DELETE ON "reward_payout_proofs"
FOR EACH ROW EXECUTE FUNCTION mt_arena_guard_payout_proof();

CREATE OR REPLACE FUNCTION mt_arena_guard_reward_ledger_payout()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  op "reward_payout_operations"%ROWTYPE;
  item "reward_payout_items"%ROWTYPE;
BEGIN
  IF NEW."payout_operation_id" IS NOT NULL THEN
    SELECT * INTO op FROM "reward_payout_operations" WHERE "id" = NEW."payout_operation_id";
    SELECT * INTO item FROM "reward_payout_items" WHERE "id" = NEW."reward_payout_item_id";

    IF op."id" IS NULL OR item."id" IS NULL
       OR op."status" <> 'PROCESSING'
       OR op."batch_id" <> item."batch_id"
       OR (op."kind" = 'PAYOUT' AND NEW."payout_entry_kind" <> 'PAYOUT')
       OR (op."kind" = 'REVERSAL' AND NEW."payout_entry_kind" <> 'REVERSAL')
       OR NEW."user_id" <> item."user_id"
       OR NEW."community_id" <> item."community_id"
       OR NEW."asset_type" <> item."asset_type"
       OR ABS(NEW."amount") <> item."amount" THEN
      RAISE EXCEPTION 'Payout ledger entry does not match its operation and payout item';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "reward_ledger_payout_guard"
BEFORE INSERT ON "reward_ledger"
FOR EACH ROW EXECUTE FUNCTION mt_arena_guard_reward_ledger_payout();
