CREATE TABLE responses (
  receipt_hash TEXT PRIMARY KEY,
  payload TEXT,
  expires INTEGER NOT NULL DEFAULT (unixepoch() + 90 * 86400)
);
CREATE INDEX responses_expiry ON responses(expires);
