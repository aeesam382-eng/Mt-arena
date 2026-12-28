-- MT ARENA community heroes, frozen tournament rewards, task progress and immutable reward ledger.
-- Additive only. This migration is intended for disposable CI/test databases first.
-- It must not be applied to preview or production until separately approved.

CREATE TYPE "HeroAwardType" AS ENUM ('CHAMPION', 'MVP', 'ACTIVITY', 'TEAM_CHAMPION');
CREATE TYPE "PerformanceSource" AS ENUM ('SYSTEM', 'RECORDED_MANUAL');
CREATE TYPE "ChampionReservationStatus" AS ENUM ('RESERVED', 'CONFIRMED', 'RELEASED', 'EXPIRED', 'CANCELLED');
CREATE TYPE "RewardAssetType" AS ENUM ('POINTS', 'CASH', 'GAME_CURRENCY');
CREATE TYPE "RewardPayoutStatus" AS ENUM ('DRAFT', 'PREPARED', 'APPROVED', 'PROCESSING', 'PAID', 'REJECTED', 'CLAIM_EXPIRED');
CREATE TYPE "RewardTaskCadence" AS ENUM ('DAILY', 'WEEKLY', 'ELITE');
CREATE TYPE "TaskCompletionStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'AWARDED');
CREATE TYPE "RewardReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "ScheduledContentStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'PUBLISHING', 'PUBLISHED', 'CANCELLED');

CREATE TABLE "community_hero_configs" (
  "id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "minimum_activity_sample" INTEGER NOT NULL DEFAULT 5,
  "minimum_hero_points" INTEGER NOT NULL DEFAULT 1,
  "maximum_hero_points" INTEGER NOT NULL DEFAULT 100,
  "daily_points_cap" INTEGER NOT NULL DEFAULT 100,
  "activity_window_days" INTEGER NOT NULL DEFAULT 7,
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "config" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "community_hero_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_hero_configs_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "community_hero_configs_limits_check" CHECK ("minimum_activity_sample" >= 1 AND "minimum_hero_points" >= 0 AND "maximum_hero_points" >= "minimum_hero_points" AND "daily_points_cap" >= 0 AND "activity_window_days" >= 1)
);
CREATE UNIQUE INDEX "community_hero_configs_community_id_key" ON "community_hero_configs"("community_id");

CREATE TABLE "tournament_reward_snapshots" (
  "id" TEXT NOT NULL,
  "tournament_id" TEXT NOT NULL,
  "policy_version" TEXT NOT NULL,
  "policy_snapshot" JSONB NOT NULL,
  "mvp_formula" JSONB NOT NULL,
  "announced_rewards" JSONB NOT NULL,
  "frozen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tournament_reward_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tournament_reward_snapshots_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "tournament_reward_snapshots_tournament_id_key" ON "tournament_reward_snapshots"("tournament_id");

CREATE TABLE "hero_awards" (
  "id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "tournament_id" TEXT,
  "user_id" TEXT,
  "entry_id" TEXT,
  "type" "HeroAwardType" NOT NULL,
  "title" TEXT NOT NULL,
  "rank" INTEGER,
  "points_awarded" INTEGER NOT NULL DEFAULT 0,
  "metadata" JSONB,
  "awarded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "hero_awards_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "hero_awards_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "hero_awards_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hero_awards_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hero_awards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hero_awards_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "hero_awards_points_check" CHECK ("points_awarded" >= 0)
);
CREATE INDEX "hero_awards_community_id_type_awarded_at_idx" ON "hero_awards"("community_id", "type", "awarded_at");
CREATE INDEX "hero_awards_tournament_id_type_idx" ON "hero_awards"("tournament_id", "type");
CREATE INDEX "hero_awards_user_id_awarded_at_idx" ON "hero_awards"("user_id", "awarded_at");

CREATE TABLE "tournament_performance" (
  "id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "tournament_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "entry_id" TEXT,
  "user_id" TEXT NOT NULL,
  "metric_key" TEXT NOT NULL,
  "metric_value" DECIMAL(18,4) NOT NULL,
  "source" "PerformanceSource" NOT NULL,
  "source_reference" TEXT,
  "recorded_by_user_id" TEXT,
  "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "metadata" JSONB,
  CONSTRAINT "tournament_performance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "tournament_performance_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "tournament_performance_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_performance_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_performance_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_performance_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_performance_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "tournament_performance_source_actor_check" CHECK (("source" = 'SYSTEM' AND "recorded_by_user_id" IS NULL) OR ("source" = 'RECORDED_MANUAL' AND "recorded_by_user_id" IS NOT NULL)),
  CONSTRAINT "tournament_performance_value_check" CHECK ("metric_value" >= 0)
);
CREATE INDEX "tournament_performance_tournament_id_user_id_idx" ON "tournament_performance"("tournament_id", "user_id");
CREATE INDEX "tournament_performance_tournament_id_metric_key_idx" ON "tournament_performance"("tournament_id", "metric_key");
CREATE INDEX "tournament_performance_community_id_recorded_at_idx" ON "tournament_performance"("community_id", "recorded_at");

CREATE TABLE "champion_reservations" (
  "id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "source_tournament_id" TEXT NOT NULL,
  "target_tournament_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "slot_number" INTEGER NOT NULL,
  "winning_user_id" TEXT,
  "winning_entry_id" TEXT,
  "roster_user_ids" JSONB NOT NULL,
  "status" "ChampionReservationStatus" NOT NULL DEFAULT 'RESERVED',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "confirmed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "champion_reservations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "champion_reservations_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "champion_reservations_source_tournament_id_fkey" FOREIGN KEY ("source_tournament_id") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "champion_reservations_target_tournament_id_fkey" FOREIGN KEY ("target_tournament_id") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "champion_reservations_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "champion_reservations_winning_user_id_fkey" FOREIGN KEY ("winning_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "champion_reservations_winning_entry_id_fkey" FOREIGN KEY ("winning_entry_id") REFERENCES "TournamentEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "champion_reservations_target_slot_check" CHECK ("slot_number" BETWEEN 1 AND 3),
  CONSTRAINT "champion_reservations_winner_check" CHECK (("winning_user_id" IS NOT NULL AND "winning_entry_id" IS NULL) OR ("winning_user_id" IS NULL AND "winning_entry_id" IS NOT NULL)),
  CONSTRAINT "champion_reservations_roster_check" CHECK (jsonb_typeof("roster_user_ids") = 'array' AND jsonb_array_length("roster_user_ids") >= 1)
);
CREATE UNIQUE INDEX "champion_reservations_target_tournament_id_slot_number_key" ON "champion_reservations"("target_tournament_id", "slot_number");
CREATE UNIQUE INDEX "champion_reservations_source_target_slot_key" ON "champion_reservations"("source_tournament_id", "target_tournament_id", "slot_number");
CREATE INDEX "champion_reservations_target_tournament_id_status_expires_at_idx" ON "champion_reservations"("target_tournament_id", "status", "expires_at");
CREATE INDEX "champion_reservations_winning_user_id_status_idx" ON "champion_reservations"("winning_user_id", "status");
CREATE INDEX "champion_reservations_winning_entry_id_status_idx" ON "champion_reservations"("winning_entry_id", "status");

CREATE TABLE "reward_policies" (
  "id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "policy" JSONB NOT NULL,
  "created_by_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reward_policies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_policies_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_policies_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "reward_policies_community_id_version_key" ON "reward_policies"("community_id", "version");
CREATE INDEX "reward_policies_community_id_created_at_idx" ON "reward_policies"("community_id", "created_at");

CREATE TABLE "reward_payout_batches" (
  "id" TEXT NOT NULL,
  "batch_key" TEXT NOT NULL,
  "status" "RewardPayoutStatus" NOT NULL DEFAULT 'DRAFT',
  "prepared_by_id" TEXT NOT NULL,
  "approved_by_id" TEXT,
  "approved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "reward_payout_batches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_payout_batches_batch_key_key" UNIQUE ("batch_key"),
  CONSTRAINT "reward_payout_batches_prepared_by_id_fkey" FOREIGN KEY ("prepared_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_batches_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "reward_payout_batches_status_created_at_idx" ON "reward_payout_batches"("status", "created_at");

CREATE TABLE "reward_payout_items" (
  "id" TEXT NOT NULL,
  "batch_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "game_profile_id" TEXT,
  "asset_type" "RewardAssetType" NOT NULL,
  "currency_code" TEXT,
  "game_currency_name" TEXT,
  "amount" DECIMAL(18,4) NOT NULL,
  "status" "RewardPayoutStatus" NOT NULL DEFAULT 'DRAFT',
  "idempotency_key" TEXT NOT NULL,
  "game_player_id_snapshot" TEXT,
  "game_player_id_confirmed_at" TIMESTAMP(3),
  "proof_reference" TEXT,
  "claim_deadline" TIMESTAMP(3),
  "prepared_by_id" TEXT NOT NULL,
  "approved_by_id" TEXT,
  "approved_at" TIMESTAMP(3),
  "paid_at" TIMESTAMP(3),
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "reward_payout_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_payout_items_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "reward_payout_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_items_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_items_game_profile_id_fkey" FOREIGN KEY ("game_profile_id") REFERENCES "user_game_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_items_prepared_by_id_fkey" FOREIGN KEY ("prepared_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_items_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_payout_items_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "reward_payout_items_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "reward_payout_items_player_confirmation_check" CHECK ("game_player_id_confirmed_at" IS NULL OR "game_player_id_snapshot" IS NOT NULL),
  CONSTRAINT "reward_payout_items_approval_check" CHECK (("approved_by_id" IS NULL AND "approved_at" IS NULL) OR ("approved_by_id" IS NOT NULL AND "approved_at" IS NOT NULL))
);
CREATE INDEX "reward_payout_items_user_id_status_created_at_idx" ON "reward_payout_items"("user_id", "status", "created_at");
CREATE INDEX "reward_payout_items_status_claim_deadline_idx" ON "reward_payout_items"("status", "claim_deadline");

CREATE TABLE "reward_ledger" (
  "id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "tournament_id" TEXT,
  "asset_type" "RewardAssetType" NOT NULL,
  "amount" DECIMAL(18,4) NOT NULL,
  "currency_code" TEXT,
  "game_currency_name" TEXT,
  "reason" TEXT NOT NULL,
  "correction_of_id" TEXT,
  "reward_payout_item_id" TEXT,
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reward_ledger_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_ledger_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "reward_ledger_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_ledger_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_ledger_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "Tournament"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_ledger_correction_of_id_fkey" FOREIGN KEY ("correction_of_id") REFERENCES "reward_ledger"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_ledger_reward_payout_item_id_fkey" FOREIGN KEY ("reward_payout_item_id") REFERENCES "reward_payout_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_ledger_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_ledger_amount_check" CHECK ("amount" <> 0),
  CONSTRAINT "reward_ledger_asset_details_check" CHECK (("asset_type" = 'POINTS' AND "currency_code" IS NULL AND "game_currency_name" IS NULL) OR ("asset_type" = 'CASH' AND "currency_code" IS NOT NULL AND "game_currency_name" IS NULL) OR ("asset_type" = 'GAME_CURRENCY' AND "game_currency_name" IS NOT NULL AND "currency_code" IS NULL))
);
CREATE INDEX "reward_ledger_user_id_asset_type_created_at_idx" ON "reward_ledger"("user_id", "asset_type", "created_at");
CREATE INDEX "reward_ledger_community_id_asset_type_created_at_idx" ON "reward_ledger"("community_id", "asset_type", "created_at");
CREATE INDEX "reward_ledger_tournament_id_created_at_idx" ON "reward_ledger"("tournament_id", "created_at");
CREATE INDEX "reward_ledger_correction_of_id_idx" ON "reward_ledger"("correction_of_id");
CREATE UNIQUE INDEX "reward_ledger_reward_payout_item_id_key" ON "reward_ledger"("reward_payout_item_id");

CREATE TABLE "community_tasks" (
  "id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "task_key" TEXT NOT NULL,
  "cadence" "RewardTaskCadence" NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "points" INTEGER NOT NULL,
  "max_completions_per_day" INTEGER NOT NULL DEFAULT 1,
  "repeat_decay_factor" DECIMAL(8,4) NOT NULL DEFAULT 1,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "config" JSONB,
  "valid_from" TIMESTAMP(3),
  "valid_until" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "community_tasks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_tasks_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "community_tasks_limits_check" CHECK ("points" >= 0 AND "max_completions_per_day" >= 1 AND "repeat_decay_factor" > 0 AND "repeat_decay_factor" <= 1)
);
CREATE UNIQUE INDEX "community_tasks_community_id_task_key_key" ON "community_tasks"("community_id", "task_key");
CREATE INDEX "community_tasks_community_id_cadence_is_active_idx" ON "community_tasks"("community_id", "cadence", "is_active");

CREATE TABLE "task_progress" (
  "id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "period_key" TEXT NOT NULL,
  "progress" DECIMAL(18,4) NOT NULL DEFAULT 0,
  "target" DECIMAL(18,4) NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "task_progress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_progress_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "community_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "task_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "task_progress_target_check" CHECK ("progress" >= 0 AND "target" > 0)
);
CREATE UNIQUE INDEX "task_progress_task_id_user_id_period_key_key" ON "task_progress"("task_id", "user_id", "period_key");
CREATE INDEX "task_progress_user_id_period_key_idx" ON "task_progress"("user_id", "period_key");

CREATE TABLE "task_completions" (
  "id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "period_key" TEXT NOT NULL,
  "points_awarded" INTEGER NOT NULL DEFAULT 0,
  "status" "TaskCompletionStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMP(3),
  "reviewed_by_user_id" TEXT,
  "metadata" JSONB,
  CONSTRAINT "task_completions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "task_completions_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "task_completions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "community_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "task_completions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "task_completions_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "task_completions_points_check" CHECK ("points_awarded" >= 0)
);
CREATE INDEX "task_completions_task_id_user_id_period_key_idx" ON "task_completions"("task_id", "user_id", "period_key");
CREATE INDEX "task_completions_status_completed_at_idx" ON "task_completions"("status", "completed_at");

CREATE TABLE "reward_reviews" (
  "id" TEXT NOT NULL,
  "payout_item_id" TEXT NOT NULL,
  "status" "RewardReviewStatus" NOT NULL DEFAULT 'PENDING',
  "reviewer_user_id" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMP(3),
  CONSTRAINT "reward_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reward_reviews_payout_item_id_fkey" FOREIGN KEY ("payout_item_id") REFERENCES "reward_payout_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "reward_reviews_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "reward_reviews_payout_item_id_status_idx" ON "reward_reviews"("payout_item_id", "status");
CREATE INDEX "reward_reviews_status_created_at_idx" ON "reward_reviews"("status", "created_at");

CREATE TABLE "profile_visibility_consents" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "allow_public_profile" BOOLEAN NOT NULL DEFAULT false,
  "allow_image" BOOLEAN NOT NULL DEFAULT false,
  "consented_at" TIMESTAMP(3),
  "withdrawn_at" TIMESTAMP(3),
  "image_version" TEXT,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "profile_visibility_consents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "profile_visibility_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "profile_visibility_consents_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "profile_visibility_consents_user_id_community_id_key" ON "profile_visibility_consents"("user_id", "community_id");
CREATE INDEX "profile_visibility_consents_community_id_allow_image_withdrawn_at_idx" ON "profile_visibility_consents"("community_id", "allow_image", "withdrawn_at");

CREATE TABLE "consent_withdrawal_events" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "image_version" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP(3),
  CONSTRAINT "consent_withdrawal_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consent_withdrawal_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "consent_withdrawal_events_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "consent_withdrawal_events_processed_at_created_at_idx" ON "consent_withdrawal_events"("processed_at", "created_at");
CREATE INDEX "consent_withdrawal_events_user_id_community_id_created_at_idx" ON "consent_withdrawal_events"("user_id", "community_id", "created_at");

-- Immutable snapshots: a tournament cannot change its announced reward rules after start.
CREATE OR REPLACE FUNCTION mt_arena_reject_immutable_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'This MT ARENA record is immutable; append a new version or correction instead.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "tournament_reward_snapshots_immutable"
BEFORE UPDATE OR DELETE ON "tournament_reward_snapshots"
FOR EACH ROW EXECUTE FUNCTION mt_arena_reject_immutable_mutation();

CREATE TRIGGER "reward_policies_immutable"
BEFORE UPDATE OR DELETE ON "reward_policies"
FOR EACH ROW EXECUTE FUNCTION mt_arena_reject_immutable_mutation();

CREATE TRIGGER "reward_ledger_immutable"
BEFORE UPDATE OR DELETE ON "reward_ledger"
FOR EACH ROW EXECUTE FUNCTION mt_arena_reject_immutable_mutation();


CREATE TABLE "scheduled_media_references" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "community_id" TEXT NOT NULL,
  "image_version" TEXT,
  "status" "ScheduledContentStatus" NOT NULL DEFAULT 'DRAFT',
  "scheduled_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "cancellation_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "scheduled_media_references_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "scheduled_media_references_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "scheduled_media_references_community_id_fkey" FOREIGN KEY ("community_id") REFERENCES "Community"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "scheduled_media_references_user_id_community_id_status_idx" ON "scheduled_media_references"("user_id","community_id","status");
CREATE INDEX "scheduled_media_references_status_scheduled_at_idx" ON "scheduled_media_references"("status","scheduled_at");

-- Prevent any mutation of a posted reward entry or tournament policy snapshot.
-- Corrections are appended as new ledger rows, never by rewriting the original.


-- Exactly one MVP title may be issued for a tournament.
CREATE UNIQUE INDEX "hero_awards_one_mvp_per_tournament_key"
  ON "hero_awards"("tournament_id")
  WHERE "type" = 'MVP' AND "tournament_id" IS NOT NULL;

-- Freeze announced tournament reward and MVP policy snapshots after they are recorded.
CREATE OR REPLACE FUNCTION mt_arena_reject_immutable_mutation() RETURNS trigger AS $
BEGIN
  IF TG_TABLE_NAME <> 'tournament_reward_snapshots' OR TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'This MT ARENA record is immutable; append a new version or correction instead.';
  END IF;
  IF OLD."tournament_id" IS DISTINCT FROM NEW."tournament_id"
     OR OLD."policy_version" IS DISTINCT FROM NEW."policy_version"
     OR OLD."policy_snapshot" IS DISTINCT FROM NEW."policy_snapshot"
     OR OLD."mvp_formula" IS DISTINCT FROM NEW."mvp_formula"
     OR OLD."announced_rewards" IS DISTINCT FROM NEW."announced_rewards"
     OR OLD."frozen_at" IS DISTINCT FROM NEW."frozen_at" THEN
    RAISE EXCEPTION 'Tournament reward policy snapshots are frozen; create a new tournament policy version.';
  END IF;
  RETURN NEW;
END;
$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS "tournament_reward_snapshots_immutable" ON "tournament_reward_snapshots";
CREATE TRIGGER "tournament_reward_snapshots_immutable"
BEFORE UPDATE OR DELETE ON "tournament_reward_snapshots"
FOR EACH ROW EXECUTE FUNCTION mt_arena_reject_immutable_mutation();
