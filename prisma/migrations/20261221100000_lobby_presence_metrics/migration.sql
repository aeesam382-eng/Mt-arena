ALTER TABLE "User"
ADD COLUMN IF NOT EXISTS "hidePresence" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Session_lastSeenAt_idx"
ON "Session"("lastSeenAt");
