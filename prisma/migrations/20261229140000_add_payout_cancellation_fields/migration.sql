-- Add cancellation metadata to payout operations.
-- Cancellation is valid only for CANCELLED operations.
-- All three cancellation fields must be present together.
-- Cancelled operations cannot contain completion or failure metadata.

ALTER TABLE "reward_payout_operations"
  ADD COLUMN "cancellation_reason" TEXT,
  ADD COLUMN "cancelled_by_user_id" TEXT,
  ADD COLUMN "cancelled_at" TIMESTAMP(3);

-- The cancelling user must remain referenced; deleting that user is restricted.
ALTER TABLE "reward_payout_operations"
  ADD CONSTRAINT "reward_payout_operations_cancelled_by_user_id_fkey"
  FOREIGN KEY ("cancelled_by_user_id")
  REFERENCES "User"("id")
  ON DELETE RESTRICT
  ON UPDATE CASCADE;

-- Cancellation metadata is all-or-nothing and belongs exclusively to CANCELLED.
-- CANCELLED operations must have a non-empty reason, actor, and timestamp.
-- They must not carry completion or failure metadata.
ALTER TABLE "reward_payout_operations"
  ADD CONSTRAINT "reward_payout_operations_cancellation_consistency_check"
  CHECK (
    (
      "status" = 'CANCELLED'
      AND "cancellation_reason" IS NOT NULL
      AND length(btrim("cancellation_reason")) > 0
      AND "cancelled_by_user_id" IS NOT NULL
      AND "cancelled_at" IS NOT NULL
      AND "completed_at" IS NULL
      AND "failure_reason" IS NULL
    )
    OR
    (
      "status" <> 'CANCELLED'
      AND "cancellation_reason" IS NULL
      AND "cancelled_by_user_id" IS NULL
      AND "cancelled_at" IS NULL
    )
  );

-- Match the indexes declared by RewardPayoutOperation in schema.prisma.
CREATE INDEX "reward_payout_operations_cancelled_by_user_id_cancelled_at_idx"
  ON "reward_payout_operations"("cancelled_by_user_id", "cancelled_at");

CREATE INDEX "reward_payout_operations_status_cancelled_at_idx"
  ON "reward_payout_operations"("status", "cancelled_at");