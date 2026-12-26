CREATE TABLE IF NOT EXISTS intelligence_telemetry_history (
  sample_id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL REFERENCES intelligence_devices(device_id) ON DELETE CASCADE,
  sampled_at INTEGER NOT NULL,
  cpu_percent REAL NOT NULL,
  memory_percent REAL NOT NULL,
  process_count INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS intelligence_telemetry_history_device_time
  ON intelligence_telemetry_history(device_id, sampled_at DESC);
