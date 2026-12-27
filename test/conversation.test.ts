import { describe, expect, it } from "vitest";
import {
  buildJulianMessages,
  parseCallbackTime,
  runJulianTurn,
  type AiRunner,
  type JulianState,
} from "../src/call/conversation";

const state: JulianState = {
  callerName: null,
  notes: [],
  sceneProgress: 0,
  recentTranscript: [],
};

function fakeAi(response: unknown, delayMs = 0): AiRunner {
  return {
    async run() {
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      return response;
    },
  };
}

describe("Julian conversation engine", () => {
  it("accepts a valid note and returns it", async () => {
    const ai = fakeAi({
      response: {
        reply: "Softer on the refrain. I'll try it.",
        note: {
          targetLineId: "refrain",
          direction: "softer",
          rawText: "Play the refrain softer.",
        },
      },
    });
    const result = await runJulianTurn(ai, state, "Play the refrain softer.");
    expect(result.fallback).toBe(false);
    expect(result.note).toEqual({
      targetLineId: "refrain",
      direction: "softer",
      rawText: "Play the refrain softer.",
    });
    expect(result.reply).toContain("Softer");
  });

  it("drops an invalid note and falls back", async () => {
    const ai = fakeAi({
      response: {
        reply: "Sure.",
        note: { targetLineId: "refrain", direction: "louder", rawText: "louder" },
      },
    });
    const result = await runJulianTurn(ai, state, "Make it louder.");
    expect(result.fallback).toBe(true);
    expect(result.note).toBeUndefined();
    expect(result.reply).toContain("One note");
  });

  it("falls back on invalid JSON and timeouts", async () => {
    const badJson = await runJulianTurn(fakeAi({ response: "not json" }), state, "hello");
    expect(badJson.fallback).toBe(true);
    const slow = await runJulianTurn(fakeAi({ response: { reply: "late" } }, 30), state, "hello", 5);
    expect(slow.fallback).toBe(true);
  });

  it("accepts a parseable callback time and rejects an unparseable one", async () => {
    const good = await runJulianTurn(
      fakeAi({
        response: {
          reply: "I'll call you in two minutes.",
          callback: { when: "in 2 minutes" },
        },
      }),
      state,
      "Call me in 2 minutes.",
    );
    expect(good.callback).toEqual({ when: "in 2 minutes" });
    expect(good.fallback).toBe(false);

    const bad = await runJulianTurn(
      fakeAi({
        response: {
          reply: "I'll call you next week.",
          callback: { when: "next week" },
        },
      }),
      state,
      "Call me next week.",
    );
    expect(bad.callback).toBeUndefined();
    expect(bad.fallback).toBe(true);
    expect(bad.reply).toContain("time");
  });

  it("includes notes and transcript context in the prompt", () => {
    const messages = buildJulianMessages(
      {
        callerName: "Sam",
        notes: [{ targetLineId: "final_line", direction: "slower", rawText: "slower", createdAt: 1 }],
        sceneProgress: 1,
        recentTranscript: [{ role: "caller", text: "hello" }],
      },
      "what did I say?",
    );
    expect(messages[0].content).toContain("Julian Marsh");
    expect(messages[1].content).toContain("final_line");
    expect(messages[1].content).toContain("Sam");
    expect(messages[2].content).toBe("what did I say?");
  });
});

describe("callback time parsing", () => {
  const now = new Date("2026-12-27T12:00:00Z");

  it("parses relative minutes and hours", () => {
    expect(parseCallbackTime("in 2 minutes", now)?.scheduledFor).toBe(now.getTime() + 120_000);
    expect(parseCallbackTime("in two minutes", now)?.scheduledFor).toBe(now.getTime() + 120_000);
    expect(parseCallbackTime("in 1 hour", now)?.scheduledFor).toBe(now.getTime() + 3_600_000);
    expect(parseCallbackTime("now", now)?.scheduledFor).toBe(now.getTime() + 120_000);
  });

  it("parses at/tomorrow times and rolls past times to tomorrow", () => {
    expect(parseCallbackTime("at 8 pm", now)?.scheduledFor).toBe(
      Date.parse("2026-12-27T20:00:00Z"),
    );
    expect(parseCallbackTime("tomorrow at 8 pm", now)?.scheduledFor).toBe(
      Date.parse("2026-12-28T20:00:00Z"),
    );
    expect(parseCallbackTime("at 9 am", now)?.scheduledFor).toBe(
      Date.parse("2026-12-28T09:00:00Z"),
    );
  });

  it("rejects unsupported times", () => {
    expect(parseCallbackTime("next week", now)).toBeNull();
    expect(parseCallbackTime("whenever", now)).toBeNull();
    expect(parseCallbackTime("at 13 pm", now)).toBeNull();
  });
});
