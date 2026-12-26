ALTER TABLE intelligence_telemetry_history ADD COLUMN disk_percent REAL NOT NULL DEFAULT 0;
ALTER TABLE intelligence_telemetry_history ADD COLUMN network_upload_bps REAL NOT NULL DEFAULT 0;
ALTER TABLE intelligence_telemetry_history ADD COLUMN network_download_bps REAL NOT NULL DEFAULT 0;
ALTER TABLE intelligence_telemetry_history ADD COLUMN interfaces_json TEXT NOT NULL DEFAULT '[]';
