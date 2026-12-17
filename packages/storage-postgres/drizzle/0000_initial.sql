CREATE TABLE IF NOT EXISTS content_entries (
  id UUID PRIMARY KEY,
  type VARCHAR(128) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS content_entries_type_idx ON content_entries (type);

CREATE TABLE IF NOT EXISTS content_localizations (
  id UUID PRIMARY KEY,
  content_id UUID NOT NULL REFERENCES content_entries(id),
  locale VARCHAR(16) NOT NULL,
  slug VARCHAR(512) NOT NULL,
  status VARCHAR(32) NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  current_revision_id UUID
);

CREATE INDEX IF NOT EXISTS content_localizations_content_idx
  ON content_localizations (content_id);

CREATE INDEX IF NOT EXISTS content_localizations_locale_slug_idx
  ON content_localizations (locale, slug);

CREATE UNIQUE INDEX IF NOT EXISTS content_localizations_locale_slug_unique
  ON content_localizations (locale, slug);

CREATE UNIQUE INDEX IF NOT EXISTS content_localizations_content_locale_unique
  ON content_localizations (content_id, locale);

CREATE TABLE IF NOT EXISTS content_revisions (
  id UUID PRIMARY KEY,
  localization_id UUID NOT NULL REFERENCES content_localizations(id),
  version INTEGER NOT NULL,
  status VARCHAR(32) NOT NULL,
  document JSONB NOT NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS content_revisions_localization_idx
  ON content_revisions (localization_id);

CREATE TABLE IF NOT EXISTS content_autosaves (
  localization_id UUID PRIMARY KEY REFERENCES content_localizations(id),
  base_version INTEGER NOT NULL,
  document JSONB NOT NULL,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox_events (
  id UUID PRIMARY KEY,
  type VARCHAR(255) NOT NULL,
  aggregate_id UUID NOT NULL,
  payload JSONB NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  published_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS outbox_events_unpublished_idx
  ON outbox_events (published_at, occurred_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY,
  actor_id UUID,
  action VARCHAR(128) NOT NULL,
  resource_type VARCHAR(128) NOT NULL,
  resource_id UUID NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS audit_logs_resource_idx
  ON audit_logs (resource_type, resource_id);

CREATE TABLE IF NOT EXISTS slug_redirects (
  id UUID PRIMARY KEY,
  locale VARCHAR(16) NOT NULL,
  from_slug VARCHAR(512) NOT NULL,
  to_slug VARCHAR(512) NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS slug_redirects_locale_from_unique
  ON slug_redirects (locale, from_slug);

CREATE TABLE IF NOT EXISTS taxonomies (
  id UUID PRIMARY KEY,
  name VARCHAR(128) NOT NULL UNIQUE,
  label VARCHAR(255) NOT NULL,
  localized BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS taxonomy_terms (
  id UUID PRIMARY KEY,
  taxonomy_id UUID NOT NULL REFERENCES taxonomies(id),
  slug VARCHAR(255) NOT NULL,
  label VARCHAR(255) NOT NULL,
  parent_id UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS taxonomy_terms_taxonomy_slug_unique
  ON taxonomy_terms (taxonomy_id, slug);

CREATE TABLE IF NOT EXISTS content_taxonomy_terms (
  content_id UUID NOT NULL REFERENCES content_entries(id),
  term_id UUID NOT NULL REFERENCES taxonomy_terms(id),
  PRIMARY KEY (content_id, term_id)
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email VARCHAR(320) NOT NULL UNIQUE,
  status VARCHAR(32) NOT NULL DEFAULT 'invited',
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS invites (
  id UUID PRIMARY KEY,
  email VARCHAR(320) NOT NULL,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY,
  name VARCHAR(128) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS permissions (
  id UUID PRIMARY KEY,
  name VARCHAR(128) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id),
  permission_id UUID NOT NULL REFERENCES permissions(id),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS groups (
  id UUID PRIMARY KEY,
  name VARCHAR(128) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id UUID NOT NULL REFERENCES users(id),
  role_id UUID NOT NULL REFERENCES roles(id),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS user_groups (
  user_id UUID NOT NULL REFERENCES users(id),
  group_id UUID NOT NULL REFERENCES groups(id),
  PRIMARY KEY (user_id, group_id)
);

CREATE TABLE IF NOT EXISTS plugin_configs (
  plugin_name VARCHAR(255) PRIMARY KEY,
  encrypted_payload TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS plugin_installations (
  name VARCHAR(255) PRIMARY KEY,
  version VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'installed',
  integrity VARCHAR(255),
  installed_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
