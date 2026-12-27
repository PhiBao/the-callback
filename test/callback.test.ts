import { describe, expect, it } from "vitest";
import { callbackFailureDecision } from "../src/call/callbacks";

describe("callback failure handling", () => {
  it("retries once after the first failed attempt", () => {
    const now = 1_000_000;
    expect(callbackFailureDecision(1, now)).toEqual({
      status: "scheduled",
      scheduled_for: now + 60_000,
    });
  });

  it("fails after the second failed attempt", () => {
    expect(callbackFailureDecision(2)).toEqual({ status: "failed" });
    expect(callbackFailureDecision(5)).toEqual({ status: "failed" });
  });
});
