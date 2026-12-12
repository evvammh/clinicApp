-- Sahaj: first schema. Every row that holds clinic data carries clinic_id, and the API
-- only ever reads or writes rows for the clinic of the signed-in user.

CREATE TABLE IF NOT EXISTS clinics (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'physio',
  data TEXT NOT NULL DEFAULT '{}',          -- profile, fees, packages, AI settings (JSON)
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL REFERENCES clinics(id),
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',       -- owner | physio | desk
  password_hash TEXT NOT NULL,              -- pbkdf2$iterations$salt$hash (base64)
  must_change INTEGER NOT NULL DEFAULT 1,   -- force a new password on first login
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,              -- SHA-256 of the cookie token; the token itself is never stored
  user_id TEXT NOT NULL REFERENCES users(id),
  clinic_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON auth_sessions(user_id);

CREATE TABLE IF NOT EXISTS login_attempts (
  email TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_attempts_email ON login_attempts(email, at);

-- Clinic records as JSON documents: patient, session, appointment, invoice.
CREATE TABLE IF NOT EXISTS records (
  clinic_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT,
  deleted INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (clinic_id, kind, id)
);
CREATE INDEX IF NOT EXISTS idx_records_kind ON records(clinic_id, kind, deleted);

-- Who looked at or changed what, and when (DPDP).
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clinic_id TEXT NOT NULL,
  user_id TEXT,
  action TEXT NOT NULL,
  kind TEXT,
  record_id TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_audit_clinic ON audit_log(clinic_id, at);
