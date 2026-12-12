-- One personal exercise link per patient. The link always shows the patient's latest plan.
-- Holds only what the patient needs: first name, exercises, clinic name and phone.
CREATE TABLE IF NOT EXISTS shares (
  token TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (clinic_id, patient_id)
);
