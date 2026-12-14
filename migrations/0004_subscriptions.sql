-- Subscriptions: what each clinic has paid for, and until when.
-- Every change to a clinic's plan is one row in plan_entries (trial, payment, free extension,
-- or a changed end date). The clinic's plan runs until the period_to of its latest entry
-- that has not been voided. Nothing is ever deleted, so the history is complete.

ALTER TABLE users ADD COLUMN superadmin INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS plan_entries (
  id TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL,
  kind TEXT NOT NULL,                       -- trial | payment | extension | adjust
  period_from TEXT,                         -- YYYY-MM-DD, India time
  period_to TEXT NOT NULL,                  -- YYYY-MM-DD, last day covered (inclusive)
  list_paise INTEGER NOT NULL DEFAULT 0,    -- price before discount
  discount_paise INTEGER NOT NULL DEFAULT 0,
  amount_paise INTEGER NOT NULL DEFAULT 0,  -- what was actually received
  method TEXT,                              -- cash | upi | bank | cheque | other
  reference TEXT,                           -- UPI ref, cheque number, etc.
  paid_on TEXT,                             -- YYYY-MM-DD
  receipt_no TEXT,                          -- SHJ-2026-0001, for payments above zero
  note TEXT,                                -- internal note, never shown to the clinic
  voided INTEGER NOT NULL DEFAULT 0,
  voided_reason TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_plan_clinic ON plan_entries(clinic_id, voided);

-- Sahaj's own settings, such as the UPI ID clinics pay to.
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
