-- A bill or receipt the patient opens from WhatsApp. One link per bill; the page always shows
-- the bill as it is now (a due bill shows as paid once it is collected).
CREATE TABLE IF NOT EXISTS bill_links (
  token TEXT PRIMARY KEY,
  clinic_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (clinic_id, invoice_id)
);
