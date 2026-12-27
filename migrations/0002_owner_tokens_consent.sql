ALTER TABLE playbills ADD COLUMN owner_token TEXT;
UPDATE playbills SET owner_token = lower(hex(randomblob(16))) WHERE owner_token IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_playbills_owner ON playbills(owner_token);

ALTER TABLE callers ADD COLUMN sms_consent INTEGER NOT NULL DEFAULT 0;

ALTER TABLE calls ADD COLUMN scene_performed INTEGER NOT NULL DEFAULT 0;
UPDATE calls SET scene_performed = 1 WHERE status = 'completed' AND mode = 'rehearsal';

ALTER TABLE callbacks ADD COLUMN consent_source TEXT NOT NULL DEFAULT 'web_form';
