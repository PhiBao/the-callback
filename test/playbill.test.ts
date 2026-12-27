import { describe, expect, it } from "vitest";
import { buildPublicPlaybill } from "../src/api/playbill";
import type { CallRow, CallbackRow, CallerRow, NoteRow, PlaybillRow } from "../src/db/queries";

const playbill: PlaybillRow = {
  id: "token123",
  caller_id: "caller1",
  owner_token: "owner-secret",
  opening_night_call_id: null,
  created_at: 1000,
};

const caller: CallerRow = {
  id: "caller1",
  caller_key: "secret-key",
  phone_e164: "+15550001111",
  display_name: "Sam",
  memory_enabled: 1,
  notes_count: 1,
  opening_night_status: "scheduled",
  created_at: 1000,
  last_call_at: 2000,
  sms_consent: 1,
};

const notes: NoteRow[] = [
  {
    id: "note1",
    caller_id: "caller1",
    source_call_id: "call1",
    scene_id: "scene-1",
    target_line_id: "refrain",
    direction: "softer",
    audio_tag: "[softly]",
    raw_text: "Play the refrain softer.",
    created_at: 1500,
    applied_call_id: "call2",
    applied_text: "[softly] A watch doesn't keep time. It keeps what you're waiting for.",
    applied_at: 2500,
  },
];

const calls: CallRow[] = [
  {
    id: "call1",
    caller_id: "caller1",
    twilio_call_sid: "CA1",
    direction: "inbound",
    mode: "rehearsal",
    started_at: 1100,
    ended_at: 1600,
    status: "completed",
    transcript_json: JSON.stringify([
      { role: "caller", text: "my phone is +15550001111", at: 1 },
      {
        role: "elias",
        text: "A watch doesn't keep time. It keeps what you're waiting for.",
        at: 2,
        targetLineId: "refrain",
        sceneId: "scene-1",
      },
      { role: "julian", text: "One note?", at: 3 },
    ]),
    latency_json: "{}",
    error: null,
    scene_performed: 1,
  },
  {
    id: "call2",
    caller_id: "caller1",
    twilio_call_sid: "CA2",
    direction: "inbound",
    mode: "rehearsal",
    started_at: 2100,
    ended_at: 2600,
    status: "completed",
    transcript_json: JSON.stringify([
      {
        role: "elias",
        text: "[softly] A watch doesn't keep time. It keeps what you're waiting for.",
        at: 4,
        targetLineId: "refrain",
        audioTag: "[softly]",
        noteId: "note1",
        sceneId: "reprise",
      },
    ]),
    latency_json: "{}",
    error: null,
    scene_performed: 1,
  },
];

const callback: CallbackRow = {
  id: "cb1",
  caller_id: "caller1",
  playbill_id: "token123",
  scheduled_for: 3000,
  status: "scheduled",
  twilio_call_sid: null,
  attempts: 0,
  last_error: null,
  created_at: 2000,
  updated_at: 2000,
  consent_source: "web_form",
};

describe("public playbill", () => {
  it("returns notes, applied lines, and transcript excerpts without PII", () => {
    const result = buildPublicPlaybill({ playbill, caller, notes, calls, callback });
    expect(result.outsideEar).toBe("Outside Ear");
    expect(result.ownerView).toBe(false);
    expect(result.notes[0].rawText).toBe("Play the refrain softer.");
    expect(result.notes[0].appliedText).toContain("[softly]");
    expect(result.openingNight.status).toBe("scheduled");
    expect(result.transcripts).toHaveLength(2);
    expect(result.transcripts[0].lines).toHaveLength(1);
    const json = JSON.stringify(result);
    expect(json).not.toContain("+15550001111");
    expect(json).not.toContain("secret-key");
    expect(json).not.toContain("my phone is");
    expect(result.transcripts.flatMap((t) => t.lines).every((line) => line.role !== "caller")).toBe(
      true,
    );
  });

  it("shows the owner name only in owner view", () => {
    const result = buildPublicPlaybill({
      playbill,
      caller: { ...caller, display_name: "Sam" },
      notes: [],
      calls: [],
      callback: null,
      ownerView: true,
    });
    expect(result.outsideEar).toBe("Sam");
    expect(result.ownerView).toBe(true);
  });

  it("falls back to You in owner view when no name is stored", () => {
    const result = buildPublicPlaybill({
      playbill,
      caller: { ...caller, display_name: null },
      notes: [],
      calls: [],
      callback: null,
      ownerView: true,
    });
    expect(result.outsideEar).toBe("You");
    expect(result.openingNight.status).toBe("scheduled");
  });
});
