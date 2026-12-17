CREATE TABLE IF NOT EXISTS plugin_installations (
  name VARCHAR(255) PRIMARY KEY,
  version VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'installed',
  integrity VARCHAR(255),
  installed_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
