-- App-specific operational records. Existing user ownership is retained as the
-- isolation boundary until organization membership is introduced and migrated.
CREATE TABLE IF NOT EXISTS app_records (
  record_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  app_id TEXT NOT NULL,
  record_type TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  data_json TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS app_records_owner_app_updated
  ON app_records(user_id, app_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS app_records_owner_app_type_updated
  ON app_records(user_id, app_id, record_type, updated_at DESC);
