import { z } from "zod";
import {
  DIRECTION_BY_ID,
  DIRECTIONS,
  TARGET_LINES,
  type DirectionId,
  type ScriptLine,
  type ScriptScene,
  type TargetLineId,
} from "./script";

export const NoteInputSchema = z.object({
  targetLineId: z.enum(["refrain", "final_line"]),
  direction: z.enum(["softer", "slower", "faster", "angrier", "warmer", "tired", "pause"]),
  rawText: z.string().trim().min(1).max(300),
});

export type NoteInput = z.infer<typeof NoteInputSchema>;

export interface StoredNote extends NoteInput {
  id: string;
  createdAt: number;
  audioTag: string;
}

export function validateNoteInput(input: unknown): NoteInput | null {
  const parsed = NoteInputSchema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

export function audioTagFor(direction: DirectionId): string {
  return DIRECTION_BY_ID[direction].tag;
}

export function directionLabel(direction: DirectionId): string {
  return DIRECTION_BY_ID[direction].label;
}

export function applyNoteToLine(line: ScriptLine, note: Pick<NoteInput, "targetLineId" | "direction">): string {
  if (!line.targetLineId || line.targetLineId !== note.targetLineId) return line.text;
  const tag = audioTagFor(note.direction);

  if (note.direction === "pause") {
    if (note.targetLineId === "refrain") {
      return `${tag} A watch doesn't keep time. It keeps what you're ... waiting for.`;
    }
    return `${tag} I'm ... done waiting.`;
  }

  return `${tag} ${line.text}`;
}

export function latestNoteForTarget(
  notes: Array<Pick<StoredNote, "targetLineId" | "createdAt">>,
  targetLineId: TargetLineId,
): number {
  let best = -1;
  let bestTime = -Infinity;
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    if (note.targetLineId !== targetLineId) continue;
    if (note.createdAt >= bestTime) {
      best = i;
      bestTime = note.createdAt;
    }
  }
  return best;
}

export interface AppliedLine {
  line: ScriptLine;
  appliedText: string;
  appliedNoteId?: string;
  audioTag?: string;
}

export function applyNotesToScene(
  scene: ScriptScene,
  notes: StoredNote[],
): AppliedLine[] {
  return scene.lines.map((line) => {
    if (!line.targetLineId) {
      return { line, appliedText: line.text };
    }
    const index = latestNoteForTarget(notes, line.targetLineId);
    if (index === -1) {
      return { line, appliedText: line.text };
    }
    const note = notes[index];
    return {
      line,
      appliedText: applyNoteToLine(line, note),
      appliedNoteId: note.id,
      audioTag: audioTagFor(note.direction),
    };
  });
}

export function describeDirections(): string {
  return DIRECTIONS.map((direction) => `${direction.label}: ${direction.prompt}`).join(" ");
}

export function targetLineText(targetLineId: TargetLineId): string {
  return TARGET_LINES[targetLineId];
}

export function isTargetLineId(value: string): value is TargetLineId {
  return value === "refrain" || value === "final_line";
}

export function isDirectionId(value: string): value is DirectionId {
  return DIRECTIONS.some((direction) => direction.id === value);
}
