-- Store failure explanations separately from the immutable payout intent.
-- A failure reason must exist if and only if the operation status is FAILED.

ALTER TABLE "reward_payout_operations" ADD COLUMN "failure_reason" TEXT;

ALTER TABLE "reward_payout_operations" ADD CONSTRAINT "reward_payout_operations_failure_reason_check" CHECK (
  (
    "status" = 'FAILED'
    AND "failure_reason" IS NOT NULL
    AND length(btrim("failure_reason")) > 0
  )
  OR
  (
    "status" <> 'FAILED'
    AND "failure_reason" IS NULL
  )
);
