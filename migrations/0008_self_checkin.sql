-- Patients check themselves in by scanning a QR code at the clinic.
-- One link per clinic; making a new one stops the old QR code.
CREATE TABLE IF NOT EXISTS join_links (
  token TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Check-ins per clinic, with a hash of the phone's network address (not the address), to stop misuse
CREATE TABLE IF NOT EXISTS join_log (
  clinic_id TEXT NOT NULL,
  who TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_join_log ON join_log(clinic_id, at);
-- The app asks every so often for records saved by a check-in
CREATE INDEX IF NOT EXISTS idx_records_by ON records(clinic_id, updated_by, updated_at);
