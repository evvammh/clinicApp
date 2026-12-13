-- Staff can be switched off without deleting them
ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1;

-- One row per appointment reminder sent (or failed), so nobody gets two
CREATE TABLE IF NOT EXISTS reminders (
  clinic_id TEXT NOT NULL,
  appointment_id TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  channel TEXT NOT NULL DEFAULT 'whatsapp',
  status TEXT NOT NULL,            -- sent | failed | skipped
  detail TEXT,
  PRIMARY KEY (clinic_id, appointment_id)
);

-- When scheduled jobs last ran
CREATE TABLE IF NOT EXISTS job_runs (
  name TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  info TEXT
);
