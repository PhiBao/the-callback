import {
  applyNoteToLine,
  applyNotesToScene,
  latestNoteForTarget,
  type StoredNote,
} from "./notes";
import {
  SCENES,
  TARGET_LINES,
  type ScriptLine,
  type ScriptScene,
  type TargetLineId,
} from "./script";
import type { NoteRow } from "../db/queries";

export interface PerformanceLine {
  voice: "julian" | "elias";
  text: string;
  sceneId?: string;
  lineId?: string;
  targetLineId?: TargetLineId;
  noteId?: string;
  audioTag?: string;
}

export function noteRowsToStored(rows: NoteRow[]): StoredNote[] {
  return rows.map((row) => ({
    id: row.id,
    targetLineId: row.target_line_id,
    direction: row.direction,
    rawText: row.raw_text,
    createdAt: row.created_at,
    audioTag: row.audio_tag,
  }));
}

export function buildScenePerformance(
  scene: ScriptScene,
  notes: StoredNote[],
): PerformanceLine[] {
  const applied = applyNotesToScene(scene, notes);
  return applied.map((entry) => ({
    voice: "elias" as const,
    text: entry.appliedText,
    sceneId: scene.id,
    lineId: entry.line.id,
    targetLineId: entry.line.targetLineId,
    noteId: entry.appliedNoteId,
    audioTag: entry.audioTag,
  }));
}

export function buildRepriseLines(notes: StoredNote[]): PerformanceLine[] {
  const lines: PerformanceLine[] = [];
  for (const targetLineId of ["refrain", "final_line"] as const) {
    const index = latestNoteForTarget(notes, targetLineId);
    if (index === -1) continue;
    const note = notes[index];
    const synthetic: ScriptLine = {
      id: `reprise-${targetLineId}`,
      speaker: "elias",
      text: TARGET_LINES[targetLineId],
      targetLineId,
    };
    lines.push({
      voice: "elias",
      text: applyNoteToLine(synthetic, note),
      sceneId: "reprise",
      lineId: synthetic.id,
      targetLineId,
      noteId: note.id,
      audioTag: note.audioTag,
    });
  }
  return lines;
}

export function sceneNumberForCall(previousCompletedRehearsals: number, mode: "rehearsal" | "opening"): 1 | 2 | 3 {
  if (mode === "opening") return 3;
  return Math.min(3, Math.max(1, previousCompletedRehearsals + 1)) as 1 | 2 | 3;
}

export function sceneById(sceneNumber: 1 | 2 | 3): ScriptScene {
  return SCENES[sceneNumber - 1];
}
