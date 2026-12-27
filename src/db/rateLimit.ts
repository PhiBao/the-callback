export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
  windowStart: number;
  bucketKey: string;
}

export interface RateLimitStore {
  increment(bucketKey: string, windowStart: number): Promise<number>;
}

export function utcDayWindow(now = Date.now()): number {
  const dayMs = 24 * 60 * 60 * 1000;
  return Math.floor(now / dayMs) * dayMs;
}

export function rateLimitKey(parts: Array<string | number>): string {
  return parts.map((part) => String(part).trim().toLowerCase()).join(":");
}

export function createD1RateLimitStore(db: D1Database): RateLimitStore {
  return {
    async increment(bucketKey: string, windowStart: number): Promise<number> {
      const row = await db
        .prepare(
          `INSERT INTO rate_buckets (bucket_key, window_start, count)
           VALUES (?, ?, 1)
           ON CONFLICT(bucket_key) DO UPDATE SET
             window_start = excluded.window_start,
             count = CASE
               WHEN rate_buckets.window_start = excluded.window_start THEN rate_buckets.count + 1
               ELSE 1
             END
           RETURNING count`,
        )
        .bind(bucketKey, windowStart)
        .first<{ count: number }>();
      return row?.count ?? 0;
    },
  };
}

export async function consumeRateLimit(
  store: RateLimitStore,
  bucketKey: string,
  limit: number,
  now = Date.now(),
): Promise<RateLimitResult> {
  const windowStart = utcDayWindow(now);
  const count = await store.increment(bucketKey, windowStart);
  return {
    allowed: count <= limit,
    count,
    limit,
    windowStart,
    bucketKey,
  };
}

export async function checkRateLimits(
  store: RateLimitStore,
  checks: Array<{ key: string; limit: number }>,
  now = Date.now(),
): Promise<{ allowed: boolean; failed?: RateLimitResult; results: RateLimitResult[] }> {
  const results: RateLimitResult[] = [];
  for (const check of checks) {
    const result = await consumeRateLimit(store, check.key, check.limit, now);
    results.push(result);
    if (!result.allowed) {
      return { allowed: false, failed: result, results };
    }
  }
  return { allowed: true, results };
}
