import { randomId, randomToken } from "../lib/crypto";
import type { DirectionId, TargetLineId } from "../call/script";

export interface CallerRow {
  id: string;
  caller_key: string;
  phone_e164: string | null;
  display_name: string | null;
  memory_enabled: number;
  notes_count: number;
  opening_night_status: string;
  created_at: number;
  last_call_at: number | null;
  sms_consent: number;
}

export interface CallRow {
  id: string;
  caller_id: string;
  twilio_call_sid: string | null;
  direction: "inbound" | "outbound";
  mode: "rehearsal" | "opening";
  started_at: number;
  ended_at: number | null;
  status: string;
  transcript_json: string;
  latency_json: string;
  error: string | null;
  scene_performed: number;
}

export interface NoteRow {
  id: string;
  caller_id: string;
  source_call_id: string;
  scene_id: string;
  target_line_id: TargetLineId;
  direction: DirectionId;
  audio_tag: string;
  raw_text: string;
  created_at: number;
  applied_call_id: string | null;
  applied_text: string | null;
  applied_at: number | null;
}

export interface PlaybillRow {
  id: string;
  caller_id: string;
  owner_token: string;
  opening_night_call_id: string | null;
  created_at: number;
}

export interface CallbackRow {
  id: string;
  caller_id: string;
  playbill_id: string | null;
  scheduled_for: number;
  status: "scheduled" | "calling" | "called" | "failed" | "cancelled";
  twilio_call_sid: string | null;
  attempts: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
  consent_source: string;
}

export async function findOrCreateCaller(
  db: D1Database,
  input: { callerKey: string; phoneE164?: string | null },
): Promise<CallerRow> {
  const existing = await db
    .prepare("SELECT * FROM callers WHERE caller_key = ?")
    .bind(input.callerKey)
    .first<CallerRow>();
  if (existing) {
    if (input.phoneE164 && !existing.phone_e164) {
      await db
        .prepare("UPDATE callers SET phone_e164 = ? WHERE id = ?")
        .bind(input.phoneE164, existing.id)
        .run();
      existing.phone_e164 = input.phoneE164;
    }
    return existing;
  }
  const now = Date.now();
  const id = randomId();
  await db
    .prepare(
      "INSERT INTO callers (id, caller_key, phone_e164, created_at) VALUES (?, ?, ?, ?)",
    )
    .bind(id, input.callerKey, input.phoneE164 ?? null, now)
    .run();
  return {
    id,
    caller_key: input.callerKey,
    phone_e164: input.phoneE164 ?? null,
    display_name: null,
    memory_enabled: 1,
    notes_count: 0,
    opening_night_status: "none",
    created_at: now,
    last_call_at: null,
    sms_consent: 0,
  };
}

export async function getCallerById(db: D1Database, id: string): Promise<CallerRow | null> {
  return db.prepare("SELECT * FROM callers WHERE id = ?").bind(id).first<CallerRow>();
}

export async function updateCaller(
  db: D1Database,
  id: string,
  fields: Partial<
    Pick<
      CallerRow,
      "display_name" | "memory_enabled" | "opening_night_status" | "last_call_at" | "sms_consent"
    >
  >,
): Promise<void> {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  if (!entries.length) return;
  const assignments = entries.map(([key]) => `${key} = ?`).join(", ");
  const values = entries.map(([, value]) => value);
  await db
    .prepare(`UPDATE callers SET ${assignments} WHERE id = ?`)
    .bind(...values, id)
    .run();
}

export async function insertCall(
  db: D1Database,
  input: {
    id?: string;
    callerId: string;
    twilioCallSid?: string | null;
    direction: "inbound" | "outbound";
    mode: "rehearsal" | "opening";
  },
): Promise<CallRow> {
  const id = input.id ?? randomId();
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO calls (id, caller_id, twilio_call_sid, direction, mode, started_at, status) VALUES (?, ?, ?, ?, ?, ?, 'in_progress')",
    )
    .bind(id, input.callerId, input.twilioCallSid ?? null, input.direction, input.mode, now)
    .run();
  return {
    id,
    caller_id: input.callerId,
    twilio_call_sid: input.twilioCallSid ?? null,
    direction: input.direction,
    mode: input.mode,
    started_at: now,
    ended_at: null,
    status: "in_progress",
    transcript_json: "[]",
    latency_json: "{}",
    error: null,
    scene_performed: 0,
  };
}

export async function getCallById(db: D1Database, id: string): Promise<CallRow | null> {
  return db.prepare("SELECT * FROM calls WHERE id = ?").bind(id).first<CallRow>();
}

export async function getCallByTwilioSid(
  db: D1Database,
  twilioCallSid: string,
): Promise<CallRow | null> {
  return db
    .prepare("SELECT * FROM calls WHERE twilio_call_sid = ?")
    .bind(twilioCallSid)
    .first<CallRow>();
}

export async function updateCall(
  db: D1Database,
  id: string,
  fields: Partial<
    Pick<
      CallRow,
      "ended_at" | "status" | "transcript_json" | "latency_json" | "error" | "scene_performed"
    >
  >,
): Promise<void> {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  if (!entries.length) return;
  const assignments = entries.map(([key]) => `${key} = ?`).join(", ");
  const values = entries.map(([, value]) => value);
  await db
    .prepare(`UPDATE calls SET ${assignments} WHERE id = ?`)
    .bind(...values, id)
    .run();
}

export async function listCallsByCaller(
  db: D1Database,
  callerId: string,
): Promise<CallRow[]> {
  const result = await db
    .prepare("SELECT * FROM calls WHERE caller_id = ? ORDER BY started_at ASC")
    .bind(callerId)
    .all<CallRow>();
  return result.results ?? [];
}

export async function countCompletedRehearsals(
  db: D1Database,
  callerId: string,
): Promise<number> {
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS count FROM calls WHERE caller_id = ? AND mode = 'rehearsal' AND status = 'completed' AND scene_performed = 1",
    )
    .bind(callerId)
    .first<{ count: number }>();
  return row?.count ?? 0;
}

export async function insertNote(
  db: D1Database,
  input: {
    id?: string;
    callerId: string;
    sourceCallId: string;
    sceneId: string;
    targetLineId: TargetLineId;
    direction: DirectionId;
    audioTag: string;
    rawText: string;
  },
): Promise<NoteRow> {
  const id = input.id ?? randomId();
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO notes (id, caller_id, source_call_id, scene_id, target_line_id, direction, audio_tag, raw_text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      id,
      input.callerId,
      input.sourceCallId,
      input.sceneId,
      input.targetLineId,
      input.direction,
      input.audioTag,
      input.rawText,
      now,
    )
    .run();
  await db
    .prepare("UPDATE callers SET notes_count = notes_count + 1 WHERE id = ?")
    .bind(input.callerId)
    .run();
  return {
    id,
    caller_id: input.callerId,
    source_call_id: input.sourceCallId,
    scene_id: input.sceneId,
    target_line_id: input.targetLineId,
    direction: input.direction,
    audio_tag: input.audioTag,
    raw_text: input.rawText,
    created_at: now,
    applied_call_id: null,
    applied_text: null,
    applied_at: null,
  };
}

export async function listNotes(db: D1Database, callerId: string): Promise<NoteRow[]> {
  const result = await db
    .prepare("SELECT * FROM notes WHERE caller_id = ? ORDER BY created_at ASC")
    .bind(callerId)
    .all<NoteRow>();
  return result.results ?? [];
}

export async function markNoteApplied(
  db: D1Database,
  noteId: string,
  callId: string,
  appliedText: string,
): Promise<void> {
  await db
    .prepare(
      "UPDATE notes SET applied_call_id = ?, applied_text = ?, applied_at = ? WHERE id = ? AND applied_call_id IS NULL",
    )
    .bind(callId, appliedText, Date.now(), noteId)
    .run();
}

export async function getOrCreatePlaybill(
  db: D1Database,
  callerId: string,
): Promise<PlaybillRow> {
  const existing = await db
    .prepare("SELECT * FROM playbills WHERE caller_id = ? ORDER BY created_at DESC LIMIT 1")
    .bind(callerId)
    .first<PlaybillRow>();
  if (existing) {
    if (!existing.owner_token) {
      const ownerToken = randomToken(24);
      await db
        .prepare("UPDATE playbills SET owner_token = ? WHERE id = ?")
        .bind(ownerToken, existing.id)
        .run();
      existing.owner_token = ownerToken;
    }
    return existing;
  }
  const id = randomToken(16);
  const ownerToken = randomToken(24);
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO playbills (id, caller_id, owner_token, created_at) VALUES (?, ?, ?, ?)",
    )
    .bind(id, callerId, ownerToken, now)
    .run();
  return { id, caller_id: callerId, owner_token: ownerToken, opening_night_call_id: null, created_at: now };
}

export async function getPlaybillByToken(
  db: D1Database,
  token: string,
): Promise<PlaybillRow | null> {
  return db.prepare("SELECT * FROM playbills WHERE id = ?").bind(token).first<PlaybillRow>();
}

export async function setPlaybillOpeningCall(
  db: D1Database,
  playbillId: string,
  callId: string,
): Promise<void> {
  await db
    .prepare("UPDATE playbills SET opening_night_call_id = ? WHERE id = ?")
    .bind(callId, playbillId)
    .run();
}

export async function insertCallback(
  db: D1Database,
  input: {
    callerId: string;
    playbillId: string | null;
    scheduledFor: number;
    consentSource?: string;
  },
): Promise<CallbackRow> {
  const id = randomId();
  const now = Date.now();
  const consentSource = input.consentSource || "web_form";
  await db
    .prepare(
      "INSERT INTO callbacks (id, caller_id, playbill_id, scheduled_for, status, created_at, updated_at, consent_source) VALUES (?, ?, ?, ?, 'scheduled', ?, ?, ?)",
    )
    .bind(id, input.callerId, input.playbillId, input.scheduledFor, now, now, consentSource)
    .run();
  return {
    id,
    caller_id: input.callerId,
    playbill_id: input.playbillId,
    scheduled_for: input.scheduledFor,
    status: "scheduled",
    twilio_call_sid: null,
    attempts: 0,
    last_error: null,
    created_at: now,
    updated_at: now,
    consent_source: consentSource,
  };
}

export async function getCallbackById(db: D1Database, id: string): Promise<CallbackRow | null> {
  return db.prepare("SELECT * FROM callbacks WHERE id = ?").bind(id).first<CallbackRow>();
}

export async function getCallbackByTwilioSid(
  db: D1Database,
  twilioCallSid: string,
): Promise<CallbackRow | null> {
  return db
    .prepare("SELECT * FROM callbacks WHERE twilio_call_sid = ?")
    .bind(twilioCallSid)
    .first<CallbackRow>();
}

export async function getLatestCallback(
  db: D1Database,
  callerId: string,
): Promise<CallbackRow | null> {
  return db
    .prepare("SELECT * FROM callbacks WHERE caller_id = ? ORDER BY created_at DESC LIMIT 1")
    .bind(callerId)
    .first<CallbackRow>();
}

export async function claimDueCallbacks(
  db: D1Database,
  now: number,
  limit = 5,
): Promise<CallbackRow[]> {
  const result = await db
    .prepare(
      `UPDATE callbacks
       SET status = 'calling', attempts = attempts + 1, updated_at = ?
       WHERE id IN (
         SELECT id FROM callbacks
         WHERE status = 'scheduled' AND scheduled_for <= ?
         ORDER BY scheduled_for ASC
         LIMIT ?
       ) AND status = 'scheduled'
       RETURNING *`,
    )
    .bind(now, now, limit)
    .all<CallbackRow>();
  return result.results ?? [];
}

export async function updateCallback(
  db: D1Database,
  id: string,
  fields: Partial<Pick<CallbackRow, "status" | "twilio_call_sid" | "last_error" | "scheduled_for">>,
): Promise<void> {
  const entries = Object.entries({ ...fields, updated_at: Date.now() }).filter(
    ([, value]) => value !== undefined,
  );
  if (!entries.length) return;
  const assignments = entries.map(([key]) => `${key} = ?`).join(", ");
  const values = entries.map(([, value]) => value);
  await db
    .prepare(`UPDATE callbacks SET ${assignments} WHERE id = ?`)
    .bind(...values, id)
    .run();
}

export async function deletePlaybillData(
  db: D1Database,
  token: string,
  ownerToken: string,
): Promise<boolean> {
  const playbill = await getPlaybillByToken(db, token);
  if (!playbill) return false;
  if (!ownerToken || playbill.owner_token !== ownerToken) return false;
  await db.prepare("DELETE FROM notes WHERE caller_id = ?").bind(playbill.caller_id).run();
  await db.prepare("DELETE FROM callbacks WHERE caller_id = ?").bind(playbill.caller_id).run();
  await db
    .prepare("UPDATE calls SET transcript_json = '[]' WHERE caller_id = ?")
    .bind(playbill.caller_id)
    .run();
  await db
    .prepare(
      "UPDATE callers SET phone_e164 = NULL, display_name = NULL, notes_count = 0, opening_night_status = 'none' WHERE id = ?",
    )
    .bind(playbill.caller_id)
    .run();
  await db.prepare("DELETE FROM playbills WHERE id = ?").bind(token).run();
  return true;
}

export async function hasEvent(
  db: D1Database,
  type: string,
  callId: string,
): Promise<boolean> {
  const row = await db
    .prepare("SELECT 1 AS found FROM events WHERE type = ? AND call_id = ? LIMIT 1")
    .bind(type, callId)
    .first<{ found: number }>();
  return Boolean(row?.found);
}

export async function recordEvent(
  db: D1Database,
  input: {
    callerId?: string | null;
    callId?: string | null;
    type: string;
    payload: unknown;
  },
): Promise<void> {
  await db
    .prepare(
      "INSERT INTO events (caller_id, call_id, type, payload_json, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(
      input.callerId ?? null,
      input.callId ?? null,
      input.type,
      JSON.stringify(input.payload ?? {}),
      Date.now(),
    )
    .run();
}
