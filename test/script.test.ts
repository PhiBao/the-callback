import { describe, expect, it } from "vitest";
import { DIRECTIONS, SCENES, TARGET_LINES, getScene } from "../src/call/script";

describe("play script data", () => {
  it("has three scenes and the exact target lines", () => {
    expect(SCENES).toHaveLength(3);
    expect(TARGET_LINES.refrain).toBe(
      "A watch doesn't keep time. It keeps what you're waiting for.",
    );
    expect(TARGET_LINES.final_line).toBe("I'm done waiting.");
    expect(getScene("scene-3").lines.some((line) => line.targetLineId === "final_line")).toBe(true);
  });

  it("has a refrain target in every scene", () => {
    for (const scene of SCENES) {
      expect(scene.lines.some((line) => line.targetLineId === "refrain")).toBe(true);
    }
  });

  it("has all seven note directions with audio tags", () => {
    expect(DIRECTIONS.map((d) => d.id)).toEqual([
      "softer",
      "slower",
      "faster",
      "angrier",
      "warmer",
      "tired",
      "pause",
    ]);
    expect(DIRECTIONS.every((d) => d.tag.startsWith("[") && d.tag.endsWith("]"))).toBe(true);
  });
});
