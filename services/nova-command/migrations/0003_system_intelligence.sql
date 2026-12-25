CREATE TABLE IF NOT EXISTS intelligence_pairings (
  pairing_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS intelligence_pairings_expiry ON intelligence_pairings(expires_at);
CREATE TABLE IF NOT EXISTS intelligence_devices (
  device_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  platform TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  background_enabled INTEGER NOT NULL DEFAULT 0,
  last_seen INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS intelligence_devices_user ON intelligence_devices(user_id,last_seen DESC);
CREATE TABLE IF NOT EXISTS intelligence_alerts (
  alert_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES intelligence_devices(device_id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  confirmed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  acknowledged_at TEXT
);
CREATE INDEX IF NOT EXISTS intelligence_alerts_user ON intelligence_alerts(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS intelligence_scans (
  scan_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  device_id TEXT NOT NULL REFERENCES intelligence_devices(device_id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  engine TEXT NOT NULL DEFAULT '',
  result_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS intelligence_scans_user ON intelligence_scans(user_id,created_at DESC);
CREATE TABLE IF NOT EXISTS intelligence_telemetry (
  device_id TEXT PRIMARY KEY REFERENCES intelligence_devices(device_id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
