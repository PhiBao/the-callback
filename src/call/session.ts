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
  insertCallback,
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
  return /\b(no|nope|not now|later|stop|wait)\b/i.test(text);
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
      void this.finalize("completed");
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
    appendTranscript(this.transcript, {
      role: voice,
      text,
      sceneId: meta.sceneId,
      lineId: meta.lineId,
      targetLineId: meta.targetLineId,
      noteId: meta.noteId,
      audioTag: meta.audioTag,
    });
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
    if (this.greetingSentAt !== null && this.latency.setupToFirstTextMs === undefined) {
      this.latency.setupToFirstTextMs = Date.now() - this.greetingSentAt;
    }
    await this.persistCall();
  }

  private async performLines(ws: WebSocket, lines: PerformanceLine[]): Promise<void> {
    for (const line of lines) {
      await this.speak(ws, line.voice, line.text, line);
    }
  }

  private async performScene(ws: WebSocket): Promise<void> {
    const scene = sceneById(this.sceneNumber);
    const lines = buildScenePerformance(scene, this.notes);
    await this.performLines(ws, lines);
    await this.speak(
      ws,
      "julian",
      "That's the scene. Give me one note—softer, slower, angrier, warmer, more tired, or where to pause. One direction.",
    );
    this.phase = "awaiting_note";
  }

  private async performReturningOpening(ws: WebSocket): Promise<void> {
    const latestNote = this.notes[this.notes.length - 1];
    const noteSummary = latestNote
      ? `You told me: "${latestNote.rawText.replace(/[.!?]+$/g, "")}."`
      : "You came back.";
    await this.speak(ws, "julian", `You called back. ${noteSummary} Listen.`);
    const reprise = buildRepriseLines(this.notes);
    if (reprise.length) await this.performLines(ws, reprise);
    await this.speak(ws, "julian", "Now the next scene.");
    await this.performScene(ws);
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
    await this.speak(
      ws,
      "julian",
      "It's Julian. Opening night. You gave me notes. I kept them. Listen.",
    );
    const scene = SCENE_BY_ID["scene-3"];
    const lines = buildScenePerformance(scene, this.notes);
    await this.performLines(ws, lines);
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
      if (isNegative(text) && !isAffirmative(text)) {
        await this.speak(
          ws,
          "julian",
          "That's all right. I'll be here. Call back when you want to hear a piece.",
        );
        await this.finalize("completed");
        endRelaySession(ws, "caller-declined");
        this.phase = "ended";
        return;
      }
      if (isAffirmative(text) || text.length <= 24) {
        await this.speak(ws, "julian", "Good. Listen.");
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
      await getOrCreatePlaybill(this.env.DB, this.caller.id);
    }

    if (result.callback) {
      const parsed = parseCallbackTime(result.callback.when);
      if (parsed) {
        const playbill = await getOrCreatePlaybill(this.env.DB, this.caller.id);
        await insertCallback(this.env.DB, {
          callerId: this.caller.id,
          playbillId: playbill.id,
          scheduledFor: parsed.scheduledFor,
        });
        await updateCaller(this.env.DB, this.caller.id, { opening_night_status: "scheduled" });
        this.caller.opening_night_status = "scheduled";
      }
    }

    await this.speak(ws, "julian", result.reply);
    await this.persistCall();

    if (result.endCall) {
      await this.finalize("completed");
      endRelaySession(ws, "caller-goodbye");
      this.phase = "ended";
    } else {
      this.phase = nextPhase;
    }
  }

  private async onInterrupt(ws: WebSocket, message: RelayInbound): Promise<void> {
    if (message.type !== "interrupt") return;
    const heard = typeof message.utteranceUntilInterrupt === "string"
      ? message.utteranceUntilInterrupt
      : undefined;
    trimLastAssistantToHeard(this.transcript, heard);
    if (this.lastLine?.noteId) {
      this.pendingAppliedNotes = this.pendingAppliedNotes.filter(
        (pending) => pending.noteId !== this.lastLine?.noteId,
      );
    }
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
      for (const pending of this.pendingAppliedNotes) {
        await markNoteApplied(this.env.DB, pending.noteId, this.callId, pending.text);
      }
      await updateCall(this.env.DB, this.callId, {
        status,
        ended_at: Date.now(),
        transcript_json: serializeTranscript(this.transcript),
        latency_json: JSON.stringify(this.latency),
      });

      if (this.caller) {
        if (this.mode === "opening" && status === "completed") {
          await updateCaller(this.env.DB, this.caller.id, { opening_night_status: "done" });
          this.caller.opening_night_status = "done";
        }
        if (status === "completed" && this.caller.phone_e164) {
          const alreadySent = await hasEvent(this.env.DB, "sms_playbill", this.callId);
          if (!alreadySent) {
            try {
              const playbill = await getOrCreatePlaybill(this.env.DB, this.caller.id);
              const body = `Your playbill from The Callback: ${this.env.PUBLIC_BASE_URL}/p/${playbill.id}`;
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
