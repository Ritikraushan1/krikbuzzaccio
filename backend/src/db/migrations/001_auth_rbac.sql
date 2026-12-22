-- Auth + role-based access control (RBAC) + audit log.
--
-- Effective permissions of a user =
--   (permissions of all their active roles  ∪  their direct 'allow' overrides)
--   minus their direct 'deny' overrides.

CREATE TABLE users (
  id             BIGSERIAL PRIMARY KEY,
  email          TEXT        NOT NULL,
  password_hash  TEXT        NOT NULL,
  name           TEXT        NOT NULL,
  status         TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  -- Bumped to invalidate every token issued before (logout-all, disable, password change).
  token_version  INT         NOT NULL DEFAULT 0,
  last_login_at  TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (lower(email));

CREATE TABLE roles (
  id          BIGSERIAL PRIMARY KEY,
  code        TEXT        NOT NULL UNIQUE CHECK (code ~ '^[a-z][a-z0-9_]{1,49}$'),
  name        TEXT        NOT NULL,
  description TEXT        NOT NULL DEFAULT '',
  -- Higher rank = more senior. Used to pick a user's primary role for display / the API "role" field.
  rank        INT         NOT NULL DEFAULT 0,
  -- System roles are seeded here and cannot be deleted (super_admin's permissions are also immutable).
  is_system   BOOLEAN     NOT NULL DEFAULT false,
  created_by  BIGINT      REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE permissions (
  id          BIGSERIAL PRIMARY KEY,
  code        TEXT        NOT NULL UNIQUE,   -- '<resource>.<action>'
  resource    TEXT        NOT NULL,
  action      TEXT        NOT NULL,
  description TEXT        NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (resource, action)
);

CREATE TABLE role_permissions (
  role_id       BIGINT      NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id BIGINT      NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  granted_by    BIGINT      REFERENCES users(id),
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE user_roles (
  user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id     BIGINT      NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_by BIGINT      REFERENCES users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ,                  -- NULL = permanent
  PRIMARY KEY (user_id, role_id)
);
CREATE INDEX user_roles_role_idx ON user_roles (role_id);

-- Per-user overrides on top of roles: grant one extra permission, or deny one the roles would give.
CREATE TABLE user_permissions (
  user_id       BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_id BIGINT      NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  effect        TEXT        NOT NULL CHECK (effect IN ('allow', 'deny')),
  reason        TEXT        NOT NULL DEFAULT '',
  granted_by    BIGINT      REFERENCES users(id),
  granted_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ,
  PRIMARY KEY (user_id, permission_id)
);

-- Append-only audit trail. Written in the same transaction as the change it describes.
CREATE TABLE audit_logs (
  id             BIGSERIAL PRIMARY KEY,
  actor_user_id  BIGINT      REFERENCES users(id),   -- NULL for anonymous (e.g. failed login) or system
  action         TEXT        NOT NULL,               -- e.g. 'auth.login.failed', 'user.role.assign'
  entity_type    TEXT        NOT NULL,               -- 'user' | 'role' | 'permission' | ...
  entity_id      TEXT,
  before         JSONB,
  after          JSONB,
  metadata       JSONB       NOT NULL DEFAULT '{}',
  ip             TEXT,
  user_agent     TEXT,
  request_id     TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_created_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_actor_idx   ON audit_logs (actor_user_id, id DESC);
CREATE INDEX audit_logs_entity_idx  ON audit_logs (entity_type, entity_id, id DESC);
CREATE INDEX audit_logs_action_idx  ON audit_logs (action, id DESC);

CREATE FUNCTION audit_logs_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();

-- Seed: permissions ----------------------------------------------------------

INSERT INTO permissions (code, resource, action, description) VALUES
  ('match.create',      'match',      'create',   'Add a new match'),
  ('match.update',      'match',      'update',   'Edit match details and status'),
  ('match.delete',      'match',      'delete',   'Delete a match'),
  ('match.simulate',    'match',      'simulate', 'Start/stop/control the ball simulator'),
  ('commentary.write',  'commentary', 'write',    'Post manual commentary on a ball'),
  ('commentary.edit',   'commentary', 'edit',     'Edit or remove commentary (including AI lines)'),
  ('prediction.create', 'prediction', 'create',   'Predict the runs bucket for an over'),
  ('chat.post',         'chat',       'post',     'Post in fan chat'),
  ('chat.moderate',     'chat',       'moderate', 'Delete chat messages and mute fans'),
  ('ask.use',           'ask',        'use',      'Use "Ask the match"'),
  ('user.read',         'user',       'read',     'View users and their access'),
  ('user.manage',       'user',       'manage',   'Assign roles, grant/deny permissions, disable users'),
  ('role.read',         'role',       'read',     'View roles and permissions'),
  ('role.manage',       'role',       'manage',   'Create, edit and delete roles and their permissions'),
  ('audit.read',        'audit',      'read',     'View audit logs');

-- Seed: roles ----------------------------------------------------------------

INSERT INTO roles (code, name, description, rank, is_system) VALUES
  ('super_admin',   'Super Admin',   'Full access, including role management',        100, true),
  ('admin',         'Admin',         'Runs the platform: matches, users, moderation',  80, true),
  ('match_manager', 'Match Manager', 'Adds and runs matches',                          60, true),
  ('commentator',   'Commentator',   'Writes and edits match commentary',              40, true),
  ('fan',           'Fan',           'Default role for every sign-up',                  10, true);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p ON (
  r.code = 'super_admin'
  OR (r.code = 'admin' AND p.code NOT IN ('role.manage'))
  OR (r.code = 'match_manager' AND p.code IN ('match.create', 'match.update', 'match.simulate'))
  OR (r.code = 'commentator'   AND p.code IN ('commentary.write', 'commentary.edit'))
  OR (r.code IN ('fan', 'commentator', 'match_manager') AND p.code IN ('prediction.create', 'chat.post', 'ask.use'))
);
