-- Add the dedicated tournament-entry management permission without granting it.
INSERT INTO "Permission" ("id", "key", "description")
VALUES (
  'perm_tournaments_entries_manage',
  'tournaments.entries.manage',
  'Manage tournament entry disqualification and reinstatement'
)
ON CONFLICT ("key") DO NOTHING;
