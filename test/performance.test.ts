import { describe, expect, it } from "vitest";
import {
  buildRepriseLines,
  buildScenePerformance,
  sceneById,
  sceneNumberForCall,
} from "../src/call/performance";
import { getScene, TARGET_LINES } from "../src/call/script";
import type { StoredNote } from "../src/call/notes";

const notes: StoredNote[] = [
  {
    id: "note-1",
    targetLineId: "refrain",
    direction: "softer",
    rawText: "Play the refrain softer.",
    createdAt: 1,
    audioTag: "[softly]",
  },
];

describe("performance engine", () => {
  it("performs scene lines with the note applied only to the target", () => {
    const lines = buildScenePerformance(getScene("scene-1"), notes);
    const refrain = lines.find((line) => line.targetLineId === "refrain")!;
    expect(refrain.text).toBe(`[softly] ${TARGET_LINES.refrain}`);
    expect(refrain.audioTag).toBe("[softly]");
    expect(refrain.noteId).toBe("note-1");
    const first = lines.find((line) => line.lineId === "s1-01")!;
    expect(first.text).not.toContain("[softly]");
    expect(first.noteId).toBeUndefined();
  });

  it("builds a reprise only for targets with notes", () => {
    const reprise = buildRepriseLines(notes);
    expect(reprise).toHaveLength(1);
    expect(reprise[0].text).toBe(`[softly] ${TARGET_LINES.refrain}`);
    expect(buildRepriseLines([])).toEqual([]);
  });

  it("chooses scene numbers from previous completed rehearsals and opening mode", () => {
    expect(sceneNumberForCall(0, "rehearsal")).toBe(1);
    expect(sceneNumberForCall(1, "rehearsal")).toBe(2);
    expect(sceneNumberForCall(2, "rehearsal")).toBe(3);
    expect(sceneNumberForCall(9, "rehearsal")).toBe(3);
    expect(sceneNumberForCall(0, "opening")).toBe(3);
  });

  it("returns the three scenes by number", () => {
    expect(sceneById(1).id).toBe("scene-1");
    expect(sceneById(3).id).toBe("scene-3");
  });
});
