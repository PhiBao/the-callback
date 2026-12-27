import { describe, expect, it } from "vitest";
import {
  applyNoteToLine,
  applyNotesToScene,
  audioTagFor,
  validateNoteInput,
  type StoredNote,
} from "../src/call/notes";
import { DIRECTIONS, TARGET_LINES, getScene } from "../src/call/script";

const refrainLine = getScene("scene-1").lines.find((line) => line.targetLineId === "refrain")!;
const finalLine = getScene("scene-3").lines.find((line) => line.targetLineId === "final_line")!;
const otherLine = getScene("scene-1").lines[0];

describe("note validation", () => {
  it("accepts all seven directions and both target lines", () => {
    for (const direction of DIRECTIONS) {
      for (const targetLineId of ["refrain", "final_line"] as const) {
        expect(
          validateNoteInput({ targetLineId, direction: direction.id, rawText: "a note" }),
        ).not.toBeNull();
      }
    }
  });

  it("rejects invalid directions, targets, and empty notes", () => {
    expect(validateNoteInput({ targetLineId: "refrain", direction: "louder", rawText: "x" })).toBeNull();
    expect(validateNoteInput({ targetLineId: "other", direction: "softer", rawText: "x" })).toBeNull();
    expect(validateNoteInput({ targetLineId: "refrain", direction: "softer", rawText: "   " })).toBeNull();
    expect(validateNoteInput(null)).toBeNull();
  });
});

describe("audio tag application", () => {
  it("maps each direction to its tag", () => {
    expect(audioTagFor("softer")).toBe("[softly]");
    expect(audioTagFor("slower")).toBe("[slowly]");
    expect(audioTagFor("faster")).toBe("[briskly]");
    expect(audioTagFor("angrier")).toBe("[angry]");
    expect(audioTagFor("warmer")).toBe("[warmly]");
    expect(audioTagFor("tired")).toBe("[tired]");
    expect(audioTagFor("pause")).toBe("[slowly]");
  });

  it("applies a tag only to the target line", () => {
    const applied = applyNoteToLine(refrainLine, { targetLineId: "refrain", direction: "softer" });
    expect(applied).toBe(`[softly] ${TARGET_LINES.refrain}`);
    expect(applyNoteToLine(otherLine, { targetLineId: "refrain", direction: "softer" })).toBe(
      otherLine.text,
    );
    expect(
      applyNoteToLine(finalLine, { targetLineId: "refrain", direction: "softer" }),
    ).toBe(finalLine.text);
  });

  it("applies to final line and handles pause ellipsis", () => {
    expect(
      applyNoteToLine(finalLine, { targetLineId: "final_line", direction: "angrier" }),
    ).toBe(`[angry] ${TARGET_LINES.final_line}`);
    expect(
      applyNoteToLine(refrainLine, { targetLineId: "refrain", direction: "pause" }),
    ).toBe("[slowly] A watch doesn't keep time. It keeps what you're ... waiting for.");
    expect(
      applyNoteToLine(finalLine, { targetLineId: "final_line", direction: "pause" }),
    ).toBe("[slowly] I'm ... done waiting.");
  });

  it("applies the latest note for a target in a scene", () => {
    const notes: StoredNote[] = [
      {
        id: "n1",
        targetLineId: "refrain",
        direction: "softer",
        rawText: "softer",
        createdAt: 1,
        audioTag: "[softly]",
      },
      {
        id: "n2",
        targetLineId: "refrain",
        direction: "slower",
        rawText: "slower",
        createdAt: 2,
        audioTag: "[slowly]",
      },
    ];
    const applied = applyNotesToScene(getScene("scene-1"), notes);
    const refrain = applied.find((entry) => entry.line.targetLineId === "refrain")!;
    expect(refrain.appliedNoteId).toBe("n2");
    expect(refrain.appliedText).toBe(`[slowly] ${TARGET_LINES.refrain}`);
    const nonTarget = applied.find((entry) => entry.line.id === "s1-01")!;
    expect(nonTarget.appliedText).toBe(nonTarget.line.text);
    expect(nonTarget.appliedNoteId).toBeUndefined();
  });
});
