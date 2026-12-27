import { describe, expect, it } from "vitest";
import { callbackFailureDecision } from "../src/call/callbacks";
import { CallbackRequestSchema, callbackSchedule } from "../src/api/callback";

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

describe("callback request validation", () => {
  it("accepts a valid E.164 number and default schedule", () => {
    const parsed = CallbackRequestSchema.safeParse({
      phone: "+14155550123",
      demoCode: "ABC123",
      consent: true,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.minutes).toBe(2);
  });

  it("rejects local numbers, missing codes, and out-of-range minutes", () => {
    expect(
      CallbackRequestSchema.safeParse({ phone: "555-0100", demoCode: "ABC123", consent: true }).success,
    ).toBe(false);
    expect(
      CallbackRequestSchema.safeParse({ phone: "+14155550123", demoCode: "", consent: true }).success,
    ).toBe(false);
    expect(
      CallbackRequestSchema.safeParse({
        phone: "+14155550123",
        demoCode: "ABC123",
        minutes: 0,
        consent: true,
      }).success,
    ).toBe(false);
    expect(
      CallbackRequestSchema.safeParse({
        phone: "+14155550123",
        demoCode: "ABC123",
        consent: false,
      }).success,
    ).toBe(false);
  });

  it("schedules relative to now", () => {
    const now = 1_000_000;
    expect(callbackSchedule(2, now)).toBe(now + 120_000);
    expect(callbackSchedule(10, now)).toBe(now + 600_000);
  });
});
