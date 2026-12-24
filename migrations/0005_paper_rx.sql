-- Handwritten prescriptions.
-- snaps: a one-time link shown as a QR on the laptop, so a phone can send photos into one visit.
--   Lives 10 minutes, takes at most 6 photos, needs no sign-in on the phone.
-- rx_links: what the patient opens from WhatsApp: the prescription photos of one visit,
--   with the clinic's name and phone and the next visit date. Nothing else about the patient.
CREATE TABLE IF NOT EXISTS snaps (
  token TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  files TEXT NOT NULL DEFAULT '[]',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS rx_links (
  token TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS rx_links_patient ON rx_links (clinic_id, patient_id);
