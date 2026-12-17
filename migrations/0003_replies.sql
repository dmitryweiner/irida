-- Keep the reference when the original is deleted. Never duplicate its body.
ALTER TABLE messages ADD COLUMN replyTo TEXT;
