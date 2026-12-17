ALTER TABLE content_localizations
  ADD COLUMN IF NOT EXISTS is_home BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS content_localizations_home_locale_unique
  ON content_localizations (locale)
  WHERE is_home = TRUE;
