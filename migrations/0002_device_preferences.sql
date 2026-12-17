-- A preference belongs to a browser and account, not a login session.
CREATE TABLE device_modes (
  device TEXT NOT NULL, peer TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (device, peer)
);
INSERT INTO device_modes SELECT device, peer FROM modes;
DROP TABLE modes;
ALTER TABLE device_modes RENAME TO modes;

-- One bounded counter per sender. Deleting a message cannot restore quota.
CREATE TABLE send_limits (
  uid TEXT PRIMARY KEY REFERENCES users(id), started INTEGER NOT NULL,
  sent INTEGER NOT NULL
);
CREATE INDEX session_expiration ON sessions(expires);
CREATE INDEX contact_reverse ON contacts(peer);
CREATE INDEX transfer_expiration ON transfers(expires);
