CREATE TYPE "UserLanguage" AS ENUM ('en', 'ar', 'hi', 'pt', 'de');

ALTER TABLE "User"
ADD COLUMN "preferredLanguage" "UserLanguage" NOT NULL DEFAULT 'en';
