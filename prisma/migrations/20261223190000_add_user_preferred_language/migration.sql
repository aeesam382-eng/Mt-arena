ALTER TABLE "User"
ADD COLUMN "preferredLanguage" TEXT NOT NULL DEFAULT 'en';

ALTER TABLE "User"
ADD CONSTRAINT "User_preferredLanguage_check"
CHECK ("preferredLanguage" IN ('en', 'ar', 'hi', 'pt', 'de'));
