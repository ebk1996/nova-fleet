CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  session_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_expiry ON sessions(user_id, expires_at);

CREATE TABLE IF NOT EXISTS workspaces (
  workspace_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  app_id TEXT NOT NULL,
  name TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{"entries":[]}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS workspaces_user_app ON workspaces(user_id, app_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS workspace_backups (
  backup_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL REFERENCES workspaces(workspace_id) ON DELETE CASCADE,
  app_id TEXT NOT NULL,
  version_no INTEGER NOT NULL CHECK (version_no BETWEEN 1 AND 10),
  label TEXT NOT NULL,
  data_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS backups_user_version ON workspace_backups(user_id, version_no, created_at DESC);
CREATE INDEX IF NOT EXISTS backups_workspace ON workspace_backups(user_id, workspace_id, created_at DESC);

CREATE TABLE IF NOT EXISTS policy_snapshots (
  snapshot_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  source_url TEXT NOT NULL,
  source_host TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  excerpt TEXT NOT NULL,
  candidate_assets_json TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (review_status IN ('needs_review','reviewed')),
  fetched_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bounty_programs (
  program_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  program_url TEXT NOT NULL,
  policy_url TEXT NOT NULL DEFAULT '',
  policy_snapshot_id TEXT REFERENCES policy_snapshots(snapshot_id),
  scope_version TEXT NOT NULL,
  assets_json TEXT NOT NULL,
  excluded_assets_json TEXT NOT NULL DEFAULT '[]',
  expires_at TEXT NOT NULL,
  authorization_confirmed_at TEXT NOT NULL,
  scope_review_status TEXT NOT NULL DEFAULT 'needs_review' CHECK (scope_review_status IN ('needs_review','verified','revoked')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bounty_programs_user_expiry ON bounty_programs(user_id, expires_at);

CREATE TABLE IF NOT EXISTS bounty_findings (
  finding_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  program_id TEXT NOT NULL REFERENCES bounty_programs(program_id) ON DELETE CASCADE,
  asset TEXT NOT NULL,
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical','high','medium','low','informational')),
  summary TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','triaged','confirmed','duplicate','closed')),
  source_type TEXT NOT NULL DEFAULT 'user_reported' CHECK (source_type IN ('user_reported','agent_suggested','imported')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bounty_findings_user_date ON bounty_findings(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bounty_findings_program ON bounty_findings(user_id, program_id, severity, status);

CREATE TABLE IF NOT EXISTS agent_tasks (
  task_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('completed','failed','approval_required')),
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS agent_tasks_user_date ON agent_tasks(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS experiments (
  experiment_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  agent TEXT NOT NULL,
  baseline REAL NOT NULL,
  candidate REAL NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('accepted','rejected')),
  notes TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  details_json TEXT NOT NULL,
  previous_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS audit_log_user_date ON audit_log(user_id, at DESC);

CREATE TABLE IF NOT EXISTS auth_attempts (
  attempt_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_started INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS version_slots (
  version_no INTEGER PRIMARY KEY CHECK (version_no BETWEEN 1 AND 10),
  label TEXT NOT NULL
);
INSERT OR IGNORE INTO version_slots(version_no,label) VALUES
  (1,'NOVA 1'),(2,'NOVA 2'),(3,'NOVA 3'),(4,'NOVA 4'),(5,'NOVA 5'),
  (6,'NOVA 6'),(7,'NOVA 7'),(8,'NOVA 8'),(9,'NOVA 9'),(10,'NOVA 10');
