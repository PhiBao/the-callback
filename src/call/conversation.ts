import { z } from "zod";
import { validateNoteInput, type NoteInput, type StoredNote } from "./notes";
import { JULIAN_JSON_SCHEMA, buildJulianSystemPrompt } from "./prompts";
import type { DirectionId, TargetLineId } from "./script";

export const JULIAN_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

export interface AiRunner {
  run(model: string, input: unknown): Promise<unknown>;
}

export interface JulianState {
  callerName?: string | null;
  notes: Array<Pick<StoredNote, "targetLineId" | "direction" | "rawText" | "createdAt">>;
  sceneProgress: number;
  recentTranscript: Array<{ role: "caller" | "julian"; text: string }>;
}

export interface JulianTurnResult {
  reply: string;
  note?: NoteInput;
  callback?: { when: string };
  callerName?: string;
  smsConsent?: boolean;
  endCall?: boolean;
  fallback: boolean;
}

const LlmOutputSchema = z.object({
  reply: z.string().trim().min(1).max(600),
  note: z
    .object({
      targetLineId: z.enum(["refrain", "final_line"]),
      direction: z.enum(["softer", "slower", "faster", "angrier", "warmer", "tired", "pause"]),
      rawText: z.string().trim().min(1).max(300),
    })
    .nullable()
    .optional(),
  callback: z
    .object({ when: z.string().trim().min(1).max(80) })
    .nullable()
    .optional(),
  callerName: z.string().trim().min(1).max(40).nullable().optional(),
  smsConsent: z.boolean().nullable().optional(),
  endCall: z.boolean().optional(),
});

const FALLBACK_REPLY =
  "One note—softer, slower, angrier, warmer, more tired, or where to pause. One direction, and I'll try it.";
const FALLBACK_CALLBACK_REPLY =
  "Give me a time and I'll ring you for opening night. Two minutes from now works.";

function fallback(reply = FALLBACK_REPLY): JulianTurnResult {
  return { reply, fallback: true };
}

function extractJsonResponse(raw: unknown): unknown {
  if (raw && typeof raw === "object") {
    const record = raw as Record<string, unknown>;
    if ("response" in record) {
      const response = record.response;
      if (typeof response === "string") {
        try {
          return JSON.parse(response);
        } catch {
          return null;
        }
      }
      return response;
    }
  }
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
  return null;
}

export function buildJulianMessages(state: JulianState, callerText: string) {
  const context = {
    callerName: state.callerName ?? null,
    sceneProgress: state.sceneProgress,
    notes: state.notes.map((note) => ({
      targetLineId: note.targetLineId,
      direction: note.direction,
      rawText: note.rawText,
    })),
    recentTranscript: state.recentTranscript.slice(-6),
  };
  return [
    { role: "system", content: buildJulianSystemPrompt() },
    { role: "system", content: `Current conversation context (JSON): ${JSON.stringify(context)}` },
    { role: "user", content: callerText },
  ];
}

export async function runJulianTurn(
  ai: AiRunner,
  state: JulianState,
  callerText: string,
  timeoutMs = 2500,
): Promise<JulianTurnResult> {
  const messages = buildJulianMessages(state, callerText);
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const raw = await Promise.race([
      ai.run(JULIAN_MODEL, {
        messages,
        response_format: {
          type: "json_schema",
          json_schema: JULIAN_JSON_SCHEMA,
        },
        max_tokens: 220,
        temperature: 0.7,
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("julian_timeout")), timeoutMs);
      }),
    ]);

    const parsedJson = extractJsonResponse(raw);
    const parsed = LlmOutputSchema.safeParse(parsedJson);
    if (!parsed.success) return fallback();

    const output = parsed.data;
    const noteInput = output.note ? validateNoteInput(output.note) : null;
    if (output.note && !noteInput) return fallback();

    const result: JulianTurnResult = {
      reply: output.reply,
      fallback: false,
    };
    if (noteInput) result.note = noteInput;
    if (output.callback?.when) {
      if (parseCallbackTime(output.callback.when)) {
        result.callback = { when: output.callback.when };
      } else {
        return {
          ...result,
          reply: FALLBACK_CALLBACK_REPLY,
          fallback: true,
        };
      }
    }
    if (output.callerName) result.callerName = output.callerName;
    if (output.smsConsent !== undefined && output.smsConsent !== null) {
      result.smsConsent = output.smsConsent;
    }
    if (output.endCall) result.endCall = true;
    return result;
  } catch {
    return fallback();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
};

function toNumber(value: string): number | null {
  const lower = value.toLowerCase().trim();
  if (/^\d+$/.test(lower)) return Number(lower);
  return NUMBER_WORDS[lower] ?? null;
}

export function parseCallbackTime(
  text: string,
  now = new Date(),
): { scheduledFor: number; label: string } | null {
  const lower = text.toLowerCase().replace(/[.!?]+$/g, "").trim();
  const base = now.getTime();

  if (/^(now|right now|in a bit|in a minute|soon)$/.test(lower)) {
    return { scheduledFor: base + 2 * 60_000, label: "in 2 minutes" };
  }

  const relative = lower.match(
    /^in\s+(an?|one|\d+|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty)\s+(minute|minutes|min|mins|hour|hours|hr|hrs)$/,
  );
  if (relative) {
    const amount = relative[1] === "a" || relative[1] === "an" ? 1 : toNumber(relative[1]);
    if (!amount) return null;
    const unit = relative[2].startsWith("h") ? 60 * 60_000 : 60_000;
    return {
      scheduledFor: base + amount * unit,
      label: `in ${amount} ${relative[2]}`,
    };
  }

  const atMatch = lower.match(
    /^(today\s+|tomorrow\s+)?(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/,
  );
  if (atMatch) {
    const tomorrow = Boolean(atMatch[1]?.startsWith("tomorrow"));
    const hour12 = Number(atMatch[2]);
    const minute = atMatch[3] ? Number(atMatch[3]) : 0;
    if (hour12 < 1 || hour12 > 12 || minute > 59) return null;
    const isPm = atMatch[4] === "pm";
    const hour24 = (hour12 % 12) + (isPm ? 12 : 0);
    const candidate = new Date(now);
    candidate.setUTCHours(hour24, minute, 0, 0);
    if (tomorrow) candidate.setUTCDate(candidate.getUTCDate() + 1);
    else if (candidate.getTime() <= base) candidate.setUTCDate(candidate.getUTCDate() + 1);
    return {
      scheduledFor: candidate.getTime(),
      label: candidate.toISOString(),
    };
  }

  return null;
}

export function isSupportedDirection(value: string): value is DirectionId {
  return ["softer", "slower", "faster", "angrier", "warmer", "tired", "pause"].includes(value);
}

export function isSupportedTarget(value: string): value is TargetLineId {
  return value === "refrain" || value === "final_line";
}
