CREATE TABLE users(id TEXT PRIMARY KEY, sub TEXT UNIQUE NOT NULL, name TEXT NOT NULL, fingerprint TEXT);
CREATE TABLE sessions(token TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id), device TEXT NOT NULL UNIQUE, label TEXT NOT NULL, expires INTEGER NOT NULL, push TEXT);
CREATE INDEX devices ON sessions(uid);
CREATE TABLE contacts(owner TEXT, peer TEXT, PRIMARY KEY(owner,peer));
CREATE TABLE modes(device TEXT REFERENCES sessions(device) ON DELETE CASCADE, peer TEXT, PRIMARY KEY(device,peer));
CREATE TABLE messages(
 seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, sender TEXT NOT NULL, recipient TEXT NOT NULL, created INTEGER NOT NULL,
 encrypted INTEGER NOT NULL, payload TEXT NOT NULL, status INTEGER DEFAULT 0,
 hideSender INTEGER DEFAULT 0, hideRecipient INTEGER DEFAULT 0
);
CREATE INDEX conversation ON messages(sender,recipient,seq);
CREATE TABLE transfers(id TEXT PRIMARY KEY, uid TEXT, device TEXT REFERENCES sessions(device) ON DELETE CASCADE, expires INTEGER, packet TEXT);
