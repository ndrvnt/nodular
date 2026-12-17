CREATE INDEX IF NOT EXISTS invites_active_idx
  ON invites (email, expires_at, used_at);

CREATE INDEX IF NOT EXISTS user_roles_user_idx ON user_roles (user_id);
CREATE INDEX IF NOT EXISTS user_groups_user_idx ON user_groups (user_id);
