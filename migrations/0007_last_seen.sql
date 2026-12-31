-- When each login last had Sahaj open (a fresh open, or brought back to the screen), at most
-- once every 10 minutes. Only the time: nothing about what was looked at.
ALTER TABLE users ADD COLUMN last_seen_at TEXT;
