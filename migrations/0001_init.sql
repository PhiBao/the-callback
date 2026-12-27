CREATE TABLE IF NOT EXISTS callers (
  id TEXT PRIMARY KEY,
  caller_key TEXT NOT NULL UNIQUE,
  phone_e164 TEXT,
  display_name TEXT,
  memory_enabled INTEGER NOT NULL DEFAULT 1,
  notes_count INTEGER NOT NULL DEFAULT 0,
  opening_night_status TEXT NOT NULL DEFAULT 'none',
  created_at INTEGER NOT NULL,
  last_call_at INTEGER
);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  caller_id TEXT NOT NULL,
  twilio_call_sid TEXT UNIQUE,
  direction TEXT NOT NULL CHECK (direction IN ('inbound','outbound')),
  mode TEXT NOT NULL CHECK (mode IN ('rehearsal','opening')),
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  status TEXT NOT NULL DEFAULT 'in_progress',
  transcript_json TEXT NOT NULL DEFAULT '[]',
  latency_json TEXT NOT NULL DEFAULT '{}',
  error TEXT,
  FOREIGN KEY (caller_id) REFERENCES callers(id)
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  caller_id TEXT NOT NULL,
  source_call_id TEXT NOT NULL,
  scene_id TEXT NOT NULL,
  target_line_id TEXT NOT NULL,
  direction TEXT NOT NULL,
  audio_tag TEXT NOT NULL,
  raw_text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  applied_call_id TEXT,
  applied_text TEXT,
  applied_at INTEGER,
  FOREIGN KEY (caller_id) REFERENCES callers(id),
  FOREIGN KEY (source_call_id) REFERENCES calls(id)
);

CREATE TABLE IF NOT EXISTS playbills (
  id TEXT PRIMARY KEY,
  caller_id TEXT NOT NULL,
  opening_night_call_id TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (caller_id) REFERENCES callers(id)
);

CREATE TABLE IF NOT EXISTS callbacks (
  id TEXT PRIMARY KEY,
  caller_id TEXT NOT NULL,
  playbill_id TEXT,
  scheduled_for INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled','calling','called','failed','cancelled')),
  twilio_call_sid TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (caller_id) REFERENCES callers(id)
);

CREATE TABLE IF NOT EXISTS rate_buckets (
  bucket_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  caller_id TEXT,
  call_id TEXT,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_calls_caller ON calls(caller_id, started_at);
CREATE INDEX IF NOT EXISTS idx_notes_caller ON notes(caller_id, created_at);
CREATE INDEX IF NOT EXISTS idx_callbacks_due ON callbacks(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_playbills_caller ON playbills(caller_id);
