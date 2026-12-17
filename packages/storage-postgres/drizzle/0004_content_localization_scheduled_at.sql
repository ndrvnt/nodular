ALTER TABLE content_localizations
  ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;
