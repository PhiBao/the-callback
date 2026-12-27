import type { Env } from "../env";
import {
  deletePlaybillData,
  getCallerById,
  getLatestCallback,
  getPlaybillByToken,
  listCallsByCaller,
  listNotes,
  type CallRow,
  type CallbackRow,
  type CallerRow,
  type NoteRow,
  type PlaybillRow,
} from "../db/queries";
import { parseTranscript } from "../call/transcript";
import { PLAY_META } from "../call/script";

export interface PublicPlaybillNote {
  id: string;
  sceneId: string;
  rawText: string;
  direction: string;
  audioTag: string;
  targetLineId: string;
  appliedText: string | null;
  appliedAt: string | null;
}

export interface PublicPlaybillTranscriptLine {
  role: string;
  text: string;
  audioTag?: string;
  targetLineId?: string;
}

export interface PublicPlaybill {
  id: string;
  play: { title: string; actor: string };
  outsideEar: string;
  notes: PublicPlaybillNote[];
  openingNight: {
    status: string;
    scheduledFor: string | null;
    callSid: string | null;
  };
  transcripts: Array<{
    callId: string;
    mode: string;
    lines: PublicPlaybillTranscriptLine[];
  }>;
  createdAt: string;
}

export function buildPublicPlaybill(input: {
  playbill: PlaybillRow;
  caller: CallerRow;
  notes: NoteRow[];
  calls: CallRow[];
  callback: CallbackRow | null;
}): PublicPlaybill {
  const { playbill, caller, notes, calls, callback } = input;
  const noteTargets = new Set<string>(notes.map((note) => note.target_line_id));
  const transcripts = calls
    .map((call) => {
      const entries = parseTranscript(call.transcript_json).filter(
        (entry) =>
          entry.role !== "caller" &&
          Boolean(entry.targetLineId) &&
          noteTargets.has(entry.targetLineId as string),
      );
      return {
        callId: call.id,
        mode: call.mode,
        lines: entries.map((entry) => ({
          role: entry.role,
          text: entry.text,
          ...(entry.audioTag ? { audioTag: entry.audioTag } : {}),
          ...(entry.targetLineId ? { targetLineId: entry.targetLineId } : {}),
        })),
      };
    })
    .filter((transcript) => transcript.lines.length > 0);

  return {
    id: playbill.id,
    play: { title: PLAY_META.title, actor: PLAY_META.actor },
    outsideEar: caller.display_name?.trim() || "You",
    notes: notes.map((note) => ({
      id: note.id,
      sceneId: note.scene_id,
      rawText: note.raw_text,
      direction: note.direction,
      audioTag: note.audio_tag,
      targetLineId: note.target_line_id,
      appliedText: note.applied_text,
      appliedAt: note.applied_at ? new Date(note.applied_at).toISOString() : null,
    })),
    openingNight: {
      status: caller.opening_night_status || "none",
      scheduledFor: callback?.scheduled_for ? new Date(callback.scheduled_for).toISOString() : null,
      callSid: callback?.twilio_call_sid ?? null,
    },
    transcripts,
    createdAt: new Date(playbill.created_at).toISOString(),
  };
}

export async function handlePlaybill(
  request: Request,
  env: Env,
  token: string,
): Promise<Response> {
  if (request.method === "GET") {
    const playbill = await getPlaybillByToken(env.DB, token);
    if (!playbill) {
      return Response.json({ error: "Playbill not found" }, { status: 404 });
    }
    const caller = await getCallerById(env.DB, playbill.caller_id);
    if (!caller) {
      return Response.json({ error: "Playbill not found" }, { status: 404 });
    }
    const notes = await listNotes(env.DB, caller.id);
    const calls = await listCallsByCaller(env.DB, caller.id);
    const callback = await getLatestCallback(env.DB, caller.id);
    const publicPlaybill = buildPublicPlaybill({ playbill, caller, notes, calls, callback });
    return Response.json(publicPlaybill, {
      headers: { "cache-control": "no-store" },
    });
  }

  if (request.method === "POST") {
    let body: { confirm?: string } = {};
    try {
      body = (await request.json()) as { confirm?: string };
    } catch {
      return Response.json({ error: "Invalid request" }, { status: 400 });
    }
    if (body.confirm !== "delete") {
      return Response.json({ error: "Confirmation required" }, { status: 400 });
    }
    const deleted = await deletePlaybillData(env.DB, token);
    if (!deleted) {
      return Response.json({ error: "Playbill not found" }, { status: 404 });
    }
    return Response.json({ deleted: true });
  }

  return new Response("Method not allowed", { status: 405 });
}
