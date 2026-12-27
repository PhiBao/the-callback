import { describe, expect, it } from "vitest";
import {
  checkRateLimits,
  consumeRateLimit,
  rateLimitKey,
  utcDayWindow,
  type RateLimitStore,
} from "../src/db/rateLimit";

function memoryStore(): RateLimitStore {
  const buckets = new Map<string, { windowStart: number; count: number }>();
  return {
    async increment(bucketKey, windowStart) {
      const current = buckets.get(bucketKey);
      const next =
        current && current.windowStart === windowStart
          ? { windowStart, count: current.count + 1 }
          : { windowStart, count: 1 };
      buckets.set(bucketKey, next);
      return next.count;
    },
  };
}

describe("rate limits", () => {
  it("uses UTC day windows", () => {
    expect(utcDayWindow(Date.UTC(2026, 11, 27, 23, 59, 59))).toBe(Date.UTC(2026, 11, 27));
    expect(utcDayWindow(Date.UTC(2026, 11, 28, 0, 0, 0))).toBe(Date.UTC(2026, 11, 28));
  });

  it("normalizes bucket keys", () => {
    expect(rateLimitKey([" Callback ", "IP", "ABC"])).toBe("callback:ip:abc");
  });

  it("allows up to the limit and rejects after", async () => {
    const store = memoryStore();
    const now = Date.UTC(2026, 11, 27, 12, 0, 0);
    const first = await consumeRateLimit(store, "test:key", 2, now);
    const second = await consumeRateLimit(store, "test:key", 2, now);
    const third = await consumeRateLimit(store, "test:key", 2, now);
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.count).toBe(3);
  });

  it("resets on the next UTC day", async () => {
    const store = memoryStore();
    const dayOne = Date.UTC(2026, 11, 27, 23, 0, 0);
    const dayTwo = Date.UTC(2026, 11, 28, 0, 1, 0);
    await consumeRateLimit(store, "test:key", 1, dayOne);
    const next = await consumeRateLimit(store, "test:key", 1, dayTwo);
    expect(next.allowed).toBe(true);
    expect(next.count).toBe(1);
  });

  it("stops checking after the first failed bucket", async () => {
    const store = memoryStore();
    const now = Date.UTC(2026, 11, 27, 12, 0, 0);
    const result = await checkRateLimits(
      store,
      [
        { key: "a", limit: 5 },
        { key: "b", limit: 0 },
        { key: "c", limit: 5 },
      ],
      now,
    );
    expect(result.allowed).toBe(false);
    expect(result.failed?.bucketKey).toBe("b");
    expect(result.results).toHaveLength(2);
  });
});
