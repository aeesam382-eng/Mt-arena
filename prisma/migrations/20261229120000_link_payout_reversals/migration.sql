-- Link each REVERSAL operation to its original completed PAYOUT.
-- Existing operations remain unlinked; no historical references are inferred.

ALTER TABLE "reward_payout_operations"
ADD COLUMN "reversal_of_operation_id" TEXT;

ALTER TABLE "reward_payout_operations"
ADD CONSTRAINT "reward_payout_operations_no_self_reversal_check"
CHECK (
  "reversal_of_operation_id" IS NULL
  OR "reversal_of_operation_id" <> "id"
);

ALTER TABLE "reward_payout_operations"
ADD CONSTRAINT "reward_payout_operations_reversal_reference_check"
CHECK (
  (
    "kind" = 'PAYOUT'
    AND "reversal_of_operation_id" IS NULL
  )
  OR
  (
    "kind" = 'REVERSAL'
    AND "reversal_of_operation_id" IS NOT NULL
  )
);

ALTER TABLE "reward_payout_operations"
ADD CONSTRAINT "reward_payout_operations_reversal_of_fkey"
FOREIGN KEY ("reversal_of_operation_id")
REFERENCES "reward_payout_operations"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

CREATE INDEX "reward_payout_operations_reversal_of_operation_id_idx"
ON "reward_payout_operations"("reversal_of_operation_id");

CREATE OR REPLACE FUNCTION mt_arena_guard_payout_operation_reversal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  original_operation "reward_payout_operations"%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."reversal_of_operation_id"
       IS DISTINCT FROM OLD."reversal_of_operation_id" THEN
      RAISE EXCEPTION
        'reversal_of_operation_id cannot be changed after creation';
    END IF;
  END IF;

  IF NEW."kind" = 'PAYOUT' THEN
    IF NEW."reversal_of_operation_id" IS NOT NULL THEN
      RAISE EXCEPTION
        'PAYOUT operations cannot reference a reversal original';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW."kind" <> 'REVERSAL'
     OR NEW."reversal_of_operation_id" IS NULL THEN
    RAISE EXCEPTION
      'REVERSAL operations require an original payout operation';
  END IF;

  IF NEW."reversal_of_operation_id" = NEW."id" THEN
    RAISE EXCEPTION
      'An operation cannot reverse itself';
  END IF;

  SELECT *
  INTO original_operation
  FROM "reward_payout_operations"
  WHERE "id" = NEW."reversal_of_operation_id"
  FOR KEY SHARE;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Original payout operation does not exist';
  END IF;

  IF original_operation."kind" <> 'PAYOUT' THEN
    RAISE EXCEPTION
      'A reversal can only reference an original PAYOUT operation';
  END IF;

  IF original_operation."status" <> 'COMPLETED' THEN
    RAISE EXCEPTION
      'Original payout operation must be COMPLETED';
  END IF;

  IF original_operation."batch_id"
     IS DISTINCT FROM NEW."batch_id" THEN
    RAISE EXCEPTION
      'Reversal and original payout must belong to the same batch';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "reward_payout_operations_reversal_guard"
BEFORE INSERT OR UPDATE OF
  "reversal_of_operation_id",
  "kind",
  "batch_id"
ON "reward_payout_operations"
FOR EACH ROW
EXECUTE FUNCTION mt_arena_guard_payout_operation_reversal();

CREATE UNIQUE INDEX
  "reward_payout_operations_one_active_reversal_per_original_key"
ON "reward_payout_operations" ("reversal_of_operation_id")
WHERE
  "kind" = 'REVERSAL'
  AND "status" IN ('PROCESSING', 'COMPLETED');
