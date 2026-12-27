import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";
import { verifyCapability } from "../twilio/signature";
import {
  endRelaySession,
  parseRelayMessage,
  sendText,
  switchVoice,
  type RelayInbound,
} from "../twilio/relay";
import { createAiRunner } from "./ai";
import { runJulianTurn, parseCallbackTime, type JulianState } from "./conversation";
import { audioTagFor, type StoredNote } from "./notes";
import {
  buildRepriseLines,
  buildScenePerformance,
  noteRowsToStored,
  sceneById,
  sceneNumberForCall,
  type PerformanceLine,
} from "./performance";
import { SCENE_BY_ID } from "./script";
import {
  appendTranscript,
  parseTranscript,
  serializeTranscript,
  trimLastAssistantToHeard,
  type TranscriptEntry,
} from "./transcript";
import {
  countCompletedRehearsals,
  getCallById,
  getCallerById,
  getOrCreatePlaybill,
  hasEvent,
  insertNote,
  listNotes,
  markNoteApplied,
  recordEvent,
  setPlaybillOpeningCall,
  updateCall,
  updateCaller,
  type CallRow,
  type CallerRow,
} from "../db/queries";
import { sendSms } from "../twilio/outbound";
import { scheduleCallback } from "./callbacks";

type Phase = "greeting" | "awaiting_note" | "interrupted" | "opening" | "ended";

interface PendingAppliedNote {
  noteId: string;
  text: string;
  lineId: string;
}

function isAffirmative(text: string): boolean {
  return /\b(yes|yeah|yep|sure|ok|okay|go|start|please|play|listen|alright|fine|do it)\b/i.test(
    text,
  );
}

function isNegative(text: string): boolean {
  return /\b(no|nope|not now|later|stop)\b/i.test(text);
}

export class CallSession extends DurableObject<Env> {
  private callId: string | null = null;
  private call: CallRow | null = null;
  private caller: CallerRow | null = null;
  private notes: StoredNote[] = [];
  private transcript: TranscriptEntry[] = [];
  private latency: {
    setupToFirstTextMs?: number;
    promptToReplyMs: number[];
    setupAt?: number;
  } = { promptToReplyMs: [] };
  private phase: Phase = "greeting";
  private sceneNumber: 1 | 2 | 3 = 1;
  private callSid: string | null = null;
  private mode: "rehearsal" | "opening" = "rehearsal";
  private lastVoice: "julian" | "elias" = "julian";
  private lastLine: PerformanceLine | null = null;
  private pendingAppliedNotes: PendingAppliedNote[] = [];
  private maxTimer: ReturnType<typeof setTimeout> | null = null;
  private finalized = false;
  private greetingSentAt: number | null = null;
  private scenePerformed = false;
  private noteSavedThisCall = false;
  private performanceCancelled = false;
  private lastGroupEntries: Array<{ entry: TranscriptEntry; line: PerformanceLine }> = [];

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const callId = url.searchParams.get("call");
    const token = url.searchParams.get("token");
    const mode = url.searchParams.get("mode") === "opening" ? "opening" : "rehearsal";

    if (!callId || !(await verifyCapability(this.env.CALLER_HMAC_SECRET, callId, token))) {
      return new Response("Invalid call capability", { status: 403 });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    this.callId = callId;
    this.mode = mode;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    server.accept();

    server.addEventListener("message", (event) => {
      void this.onMessage(server, event.data);
    });
    server.addEventListener("close", () => {
      const completed = this.scenePerformed && this.noteSavedThisCall;
      void this.finalize(completed ? "completed" : "abandoned");
    });
    server.addEventListener("error", (event) => {
      console.error(
        JSON.stringify({
          event: "relay_socket_error",
          callId: this.callId,
          callSid: this.callSid,
          error: String((event as ErrorEvent).message || "unknown"),
        }),
      );
      void this.finalize("failed");
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  private async loadCall(): Promise<boolean> {
    if (!this.callId) return false;
    this.call = await getCallById(this.env.DB, this.callId);
    if (!this.call) return false;
    this.caller = await getCallerById(this.env.DB, this.call.caller_id);
    if (!this.caller) return false;
    const noteRows = await listNotes(this.env.DB, this.caller.id);
    this.notes = noteRowsToStored(noteRows);
    this.transcript = parseTranscript(this.call.transcript_json);
    this.sceneNumber = sceneNumberForCall(
      await countCompletedRehearsals(this.env.DB, this.caller.id),
      this.mode,
    );
    return true;
  }

  private async persistCall(): Promise<void> {
    if (!this.call || !this.callId) return;
    await updateCall(this.env.DB, this.callId, {
      transcript_json: serializeTranscript(this.transcript),
      latency_json: JSON.stringify(this.latency),
    });
  }

  private async speak(
    ws: WebSocket,
    voice: "julian" | "elias",
    text: string,
    meta: Partial<PerformanceLine> = {},
  ): Promise<void> {
    if (!text.trim()) return;
    if (voice !== this.lastVoice) {
      switchVoice(ws, voice === "elias" ? "en-GB" : "en-US");
      this.lastVoice = voice;
    }
    sendText(ws, text, true);
    const entry: TranscriptEntry = {
      role: voice,
      text,
      at: Date.now(),
      sceneId: meta.sceneId,
      lineId: meta.lineId,
      targetLineId: meta.targetLineId,
      noteId: meta.noteId,
      audioTag: meta.audioTag,
    };
    this.transcript.push(entry);
    if (meta.noteId) {
      this.pendingAppliedNotes.push({
        noteId: meta.noteId,
        text,
        lineId: meta.lineId ?? "",
      });
    }
    this.lastLine = {
      voice,
      text,
      sceneId: meta.sceneId,
      lineId: meta.lineId,
      targetLineId: meta.targetLineId,
      noteId: meta.noteId,
      audioTag: meta.audioTag,
    };
    this.lastGroupEntries = [{ entry, line: this.lastLine }];
    if (this.greetingSentAt !== null && this.latency.setupToFirstTextMs === undefined) {
      this.latency.setupToFirstTextMs = Date.now() - this.greetingSentAt;
    }
    await this.persistCall();
  }

  private async speakLines(ws: WebSocket, lines: PerformanceLine[]): Promise<void> {
    const nonEmpty = lines.filter((line) => line.text.trim());
    if (!nonEmpty.length) return;
    const voice = nonEmpty[0].voice;
    if (voice !== this.lastVoice) {
      switchVoice(ws, voice === "elias" ? "en-GB" : "en-US");
      this.lastVoice = voice;
    }
    const combined = nonEmpty.map((line) => line.text).join(" ");
    sendText(ws, combined, true);
    const group: Array<{ entry: TranscriptEntry; line: PerformanceLine }> = [];
    for (const line of nonEmpty) {
      const entry: TranscriptEntry = {
        role: voice,
        text: line.text,
        at: Date.now(),
        sceneId: line.sceneId,
        lineId: line.lineId,
        targetLineId: line.targetLineId,
        noteId: line.noteId,
        audioTag: line.audioTag,
      };
      this.transcript.push(entry);
      if (line.noteId) {
        this.pendingAppliedNotes.push({
          noteId: line.noteId,
          text: line.text,
          lineId: line.lineId ?? "",
        });
      }
      group.push({ entry, line });
    }
    this.lastLine = nonEmpty[nonEmpty.length - 1];
    this.lastGroupEntries = group;
    if (this.greetingSentAt !== null && this.latency.setupToFirstTextMs === undefined) {
      this.latency.setupToFirstTextMs = Date.now() - this.greetingSentAt;
    }
    await this.persistCall();
  }

  private async performLines(ws: WebSocket, lines: PerformanceLine[]): Promise<boolean> {
    const groups: PerformanceLine[][] = [];
    for (const line of lines) {
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && lastGroup[0].voice === line.voice) lastGroup.push(line);
      else groups.push([line]);
    }
    for (const group of groups) {
      if (this.performanceCancelled) return false;
      await this.speakLines(ws, group);
      if (this.performanceCancelled) return false;
    }
    return true;
  }

  private async performScene(ws: WebSocket): Promise<void> {
    this.performanceCancelled = false;
    const scene = sceneById(this.sceneNumber);
    const lines = buildScenePerformance(scene, this.notes);
    const completed = await this.performLines(ws, lines);
    if (!completed) return;
    this.scenePerformed = true;
    await this.speak(
      ws,
      "julian",
      "That's the scene. Give me one note—softer, slower, angrier, warmer, more tired, or where to pause. One direction.",
    );
    this.phase = "awaiting_note";
  }

  private async performReturningOpening(ws: WebSocket): Promise<void> {
    this.performanceCancelled = false;
    const latestNote = this.notes[this.notes.length - 1];
    const noteSummary = latestNote
      ? `You told me: "${latestNote.rawText.replace(/[.!?]+$/g, "")}."`
      : "You came back.";
    await this.speak(ws, "julian", `You called back. ${noteSummary} Listen.`);
    if (this.performanceCancelled) return;
    const reprise = buildRepriseLines(this.notes);
    const scene = sceneById(this.sceneNumber);
    const sceneLines = buildScenePerformance(scene, this.notes);
    const completed = await this.performLines(ws, [...reprise, ...sceneLines]);
    if (!completed) return;
    this.scenePerformed = true;
    await this.speak(
      ws,
      "julian",
      "That's the scene. Give me one note—softer, slower, angrier, warmer, more tired, or where to pause. One direction.",
    );
    this.phase = "awaiting_note";
  }

  private async onMessage(ws: WebSocket, raw: unknown): Promise<void> {
    if (typeof raw !== "string") return;
    const message = parseRelayMessage(raw);
    if (!message) return;

    if (message.type === "setup") {
      await this.onSetup(ws, message);
      return;
    }

    if (message.type === "prompt") {
      if (message.last === false) return;
      const text = typeof message.voicePrompt === "string" ? message.voicePrompt.trim() : "";
      if (!text) return;
      await this.onPrompt(ws, text);
      return;
    }

    if (message.type === "interrupt") {
      await this.onInterrupt(ws, message);
      return;
    }

    if (message.type === "dtmf") {
      await this.onDtmf(ws, String(message.digit || ""));
      return;
    }

    if (message.type === "error") {
      console.error(
        JSON.stringify({
          event: "relay_error",
          callId: this.callId,
          callSid: this.callSid,
          description: message.description,
        }),
      );
    }
  }

  private async onSetup(ws: WebSocket, message: RelayInbound): Promise<void> {
    if (message.type !== "setup") return;
    this.callSid = typeof message.callSid === "string" ? message.callSid : null;
    this.greetingSentAt = Date.now();
    this.latency.setupAt = this.greetingSentAt;

    if (!(await this.loadCall())) {
      await this.speak(ws, "julian", "The stage door is closed. Try again in a moment.");
      endRelaySession(ws, "missing-call");
      this.phase = "ended";
      return;
    }

    if (this.callSid && this.call && !this.call.twilio_call_sid) {
      await this.env.DB.prepare("UPDATE calls SET twilio_call_sid = ? WHERE id = ?")
        .bind(this.callSid, this.call.id)
        .run();
    }

    const maxMinutes = Number(this.env.MAX_CALL_MINUTES || 7);
    this.maxTimer = setTimeout(() => {
      void this.endWithGoodbye(ws, "The stage lights are going down. Call me back when you have another note.");
    }, maxMinutes * 60_000);

    console.log(
      JSON.stringify({
        event: "relay_setup",
        callId: this.callId,
        callSid: this.callSid,
        mode: this.mode,
        sceneNumber: this.sceneNumber,
        notes: this.notes.length,
        connectionType: message.connectionType || "initial",
      }),
    );

    if (this.mode === "opening") {
      this.phase = "opening";
      if (this.caller) {
        const playbill = await getOrCreatePlaybill(this.env.DB, this.caller.id);
        await setPlaybillOpeningCall(this.env.DB, playbill.id, this.callId || "");
        await updateCaller(this.env.DB, this.caller.id, { opening_night_status: "called" });
        this.caller.opening_night_status = "called";
      }
      await this.performOpeningNight(ws);
      return;
    }

    if (this.sceneNumber === 1) {
      this.phase = "greeting";
      await this.speak(
        ws,
        "julian",
        "Stage door. You're my outside ear? Good. I'm Julian. I'm doing a one-man show and I'm not sure the last scene lands. Say yes and I'll do a piece for you.",
      );
      return;
    }

    await this.performReturningOpening(ws);
  }

  private async performOpeningNight(ws: WebSocket): Promise<void> {
    this.performanceCancelled = false;
    const intro = this.notes.length
      ? "It's Julian. Opening night. You gave me notes. I kept them. Listen."
      : "It's Julian. Opening night. I don't have a note from you yet. So here's the scene as written. Listen.";
    await this.speak(ws, "julian", intro);
    if (this.performanceCancelled) return;
    const scene = SCENE_BY_ID["scene-3"];
    const lines = buildScenePerformance(scene, this.notes);
    const completed = await this.performLines(ws, lines);
    if (!completed) return;
    this.scenePerformed = true;
    await this.speak(
      ws,
      "julian",
      "Thank you for being my outside ear. Your playbill is on its way. Goodnight.",
    );
    await this.finalize("completed");
    endRelaySession(ws, "opening-complete");
    this.phase = "ended";
  }

  private async onPrompt(ws: WebSocket, text: string): Promise<void> {
    const promptAt = Date.now();
    appendTranscript(this.transcript, { role: "caller", text });
    await this.persistCall();

    if (this.phase === "greeting") {
      if (isNegative(text)) {
        await this.speak(
          ws,
          "julian",
          "That's all right. I'll be here. Call back when you want to hear a piece.",
        );
        await this.finalize("declined");
        endRelaySession(ws, "caller-declined");
        this.phase = "ended";
        return;
      }
      if (isAffirmative(text)) {
        await this.speak(ws, "julian", "Good. Listen.");
        if (this.performanceCancelled) return;
        await this.performScene(ws);
        this.latency.promptToReplyMs.push(Date.now() - promptAt);
        return;
      }
      await this.handleJulianTurn(ws, text, promptAt, "greeting");
      return;
    }

    if (this.phase === "interrupted") {
      await this.handleJulianTurn(ws, text, promptAt, "awaiting_note");
      return;
    }

    if (this.phase === "awaiting_note") {
      await this.handleJulianTurn(ws, text, promptAt);
      return;
    }

    if (this.phase === "opening") {
      await this.handleJulianTurn(ws, text, promptAt);
    }
  }

  private async handleJulianTurn(
    ws: WebSocket,
    text: string,
    promptAt: number,
    nextPhase: Phase = "awaiting_note",
  ): Promise<void> {
    if (!this.caller || !this.call || !this.callId) return;
    const state: JulianState = {
      callerName: this.caller.display_name,
      notes: this.notes.map((note) => ({
        targetLineId: note.targetLineId,
        direction: note.direction,
        rawText: note.rawText,
        createdAt: note.createdAt,
      })),
      sceneProgress: this.sceneNumber,
      recentTranscript: this.transcript
        .slice(-6)
        .map((entry) => ({
          role: entry.role === "caller" ? ("caller" as const) : ("julian" as const),
          text: entry.text,
        })),
    };

    const result = await runJulianTurn(createAiRunner(this.env), state, text);
    this.latency.promptToReplyMs.push(Date.now() - promptAt);

    if (result.callerName && result.callerName !== this.caller.display_name) {
      await updateCaller(this.env.DB, this.caller.id, { display_name: result.callerName });
      this.caller.display_name = result.callerName;
    }

    if (result.smsConsent !== undefined) {
      await updateCaller(this.env.DB, this.caller.id, {
        sms_consent: result.smsConsent ? 1 : 0,
      });
      this.caller.sms_consent = result.smsConsent ? 1 : 0;
    }

    if (result.note) {
      const audioTag = audioTagFor(result.note.direction);
      const noteRow = await insertNote(this.env.DB, {
        callerId: this.caller.id,
        sourceCallId: this.callId,
        sceneId: `scene-${this.sceneNumber}`,
        targetLineId: result.note.targetLineId,
        direction: result.note.direction,
        audioTag,
        rawText: result.note.rawText,
      });
      this.notes.push({
        id: noteRow.id,
        targetLineId: noteRow.target_line_id,
        direction: noteRow.direction,
        rawText: noteRow.raw_text,
        createdAt: noteRow.created_at,
        audioTag: noteRow.audio_tag,
      });
      this.noteSavedThisCall = true;
      await getOrCreatePlaybill(this.env.DB, this.caller.id);
    }

    let reply = result.reply;
    if (result.callback) {
      if (!this.caller.phone_e164) {
        reply = "I can only ring a phone number. Use the callback form with your number, or call me back on this line.";
      } else {
        const parsed = parseCallbackTime(result.callback.when);
        if (parsed) {
          const playbill = await getOrCreatePlaybill(this.env.DB, this.caller.id);
          const scheduled = await scheduleCallback(this.env, {
            callerId: this.caller.id,
            phoneE164: this.caller.phone_e164,
            playbillId: playbill.id,
            scheduledFor: parsed.scheduledFor,
            consentSource: "in_call",
          });
          if (scheduled.ok) {
            this.caller.opening_night_status = "scheduled";
          } else {
            reply = "I couldn't book that time. Call me back and we'll try again.";
          }
        }
      }
    }

    await this.speak(ws, "julian", reply);
    await this.persistCall();

    if (result.note && !result.endCall) {
      const newest = this.notes[this.notes.length - 1];
      if (newest) {
        const reprise = buildRepriseLines([newest]);
        if (reprise.length) {
          const completed = await this.performLines(ws, reprise);
          if (!completed || this.performanceCancelled) return;
          await this.speak(
            ws,
            "julian",
            "That's the note. Call me back and I'll show you the whole scene.",
          );
        }
      }
    }

    if (result.endCall) {
      await this.finalize("completed");
      endRelaySession(ws, "caller-goodbye");
      this.phase = "ended";
    } else {
      this.phase = nextPhase;
    }
  }

  private trimLastGroupToHeard(heard?: string): void {
    if (!this.lastGroupEntries.length) {
      trimLastAssistantToHeard(this.transcript, heard);
      return;
    }
    let remaining = heard || "";
    const kept = new Set<TranscriptEntry>();
    const removedKeys = new Set<string>();
    let stopped = false;
    for (const item of this.lastGroupEntries) {
      const key = `${item.entry.noteId || ""}:${item.entry.lineId || ""}`;
      if (stopped) {
        if (item.entry.noteId) removedKeys.add(key);
        continue;
      }
      const text = item.entry.text;
      if (remaining.includes(text)) {
        kept.add(item.entry);
        const index = remaining.indexOf(text);
        remaining = remaining.slice(index + text.length).replace(/^\s+/, "");
      } else {
        const trimmed = remaining.trim();
        if (trimmed && text.startsWith(trimmed)) {
          item.entry.text = trimmed;
          kept.add(item.entry);
        }
        if (item.entry.noteId) removedKeys.add(key);
        stopped = true;
      }
    }
    const groupEntries = new Set(this.lastGroupEntries.map((item) => item.entry));
    this.transcript = this.transcript.filter(
      (entry) => !groupEntries.has(entry) || kept.has(entry),
    );
    if (removedKeys.size) {
      this.pendingAppliedNotes = this.pendingAppliedNotes.filter(
        (pending) => !removedKeys.has(`${pending.noteId}:${pending.lineId}`),
      );
    }
    this.lastGroupEntries = this.lastGroupEntries.filter((item) => kept.has(item.entry));
  }

  private async onInterrupt(ws: WebSocket, message: RelayInbound): Promise<void> {
    if (message.type !== "interrupt") return;
    this.performanceCancelled = true;
    const heard = typeof message.utteranceUntilInterrupt === "string"
      ? message.utteranceUntilInterrupt
      : undefined;
    this.trimLastGroupToHeard(heard);
    console.log(
      JSON.stringify({
        event: "relay_interrupt",
        callId: this.callId,
        phase: this.phase,
        heardChars: heard?.length ?? 0,
      }),
    );
    if (this.phase === "opening") {
      await this.speak(ws, "julian", "Hold on. You stopped me. What did you hear?");
      return;
    }
    this.phase = "interrupted";
    await this.speak(
      ws,
      "julian",
      "Hold on. You stopped me. Tell me what you heard, or give me the note.",
    );
    await this.persistCall();
  }

  private async onDtmf(ws: WebSocket, digit: string): Promise<void> {
    if (digit === "1" && this.lastLine) {
      await this.speak(ws, this.lastLine.voice, this.lastLine.text, this.lastLine);
      return;
    }
    if (digit === "0") {
      await this.endWithGoodbye(ws, "Goodnight. Call me back when you have a note.");
    }
  }

  private async endWithGoodbye(ws: WebSocket, text: string): Promise<void> {
    if (this.phase === "ended") return;
    await this.speak(ws, "julian", text);
    await this.finalize("completed");
    endRelaySession(ws, "call-complete");
    this.phase = "ended";
  }

  private async finalize(status: string): Promise<void> {
    if (this.finalized) return;
    this.finalized = true;
    if (this.maxTimer) clearTimeout(this.maxTimer);
    if (this.callId) {
      if (status === "completed" && this.scenePerformed) {
        for (const pending of this.pendingAppliedNotes) {
          await markNoteApplied(this.env.DB, pending.noteId, this.callId, pending.text);
        }
      }
      await updateCall(this.env.DB, this.callId, {
        status,
        ended_at: Date.now(),
        transcript_json: serializeTranscript(this.transcript),
        latency_json: JSON.stringify(this.latency),
        scene_performed: this.scenePerformed ? 1 : 0,
      });

      if (this.caller) {
        if (this.mode === "opening" && status === "completed") {
          await updateCaller(this.env.DB, this.caller.id, { opening_night_status: "done" });
          this.caller.opening_night_status = "done";
        }
        if (
          status === "completed" &&
          this.scenePerformed &&
          this.caller.sms_consent === 1 &&
          this.caller.phone_e164
        ) {
          const alreadySent = await hasEvent(this.env.DB, "sms_playbill", this.callId);
          if (!alreadySent) {
            try {
              const playbill = await getOrCreatePlaybill(this.env.DB, this.caller.id);
              const body = `Your playbill from The Callback: ${this.env.PUBLIC_BASE_URL}/p/${playbill.id}?owner=${playbill.owner_token}`;
              const sms = await sendSms(this.env, { to: this.caller.phone_e164, body });
              await recordEvent(this.env.DB, {
                callerId: this.caller.id,
                callId: this.callId,
                type: "sms_playbill",
                payload: { sid: sms.sid, status: sms.status },
              });
            } catch (error) {
              await recordEvent(this.env.DB, {
                callerId: this.caller.id,
                callId: this.callId,
                type: "sms_playbill_failed",
                payload: { error: error instanceof Error ? error.message : String(error) },
              });
            }
          }
        }
      }
    }
    console.log(
      JSON.stringify({
        event: "call_finalized",
        callId: this.callId,
        callSid: this.callSid,
        status,
        transcriptEntries: this.transcript.length,
      }),
    );
  }
}
