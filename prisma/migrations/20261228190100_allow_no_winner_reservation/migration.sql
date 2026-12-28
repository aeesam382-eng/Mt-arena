ALTER TABLE "champion_reservations"
DROP CONSTRAINT "champion_reservations_winner_check";

ALTER TABLE "champion_reservations"
ADD CONSTRAINT "champion_reservations_winner_check"
CHECK (
  (
    "status" = 'NO_WINNER'
    AND "winning_user_id" IS NULL
    AND "winning_entry_id" IS NULL
  )
  OR
  (
    "status" <> 'NO_WINNER'
    AND (
      (
        "winning_user_id" IS NOT NULL
        AND "winning_entry_id" IS NULL
      )
      OR
      (
        "winning_user_id" IS NULL
        AND "winning_entry_id" IS NOT NULL
      )
    )
  )
);
