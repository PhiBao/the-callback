import type { Env } from "../env";
import { checkRateLimits, createD1RateLimitStore, rateLimitKey } from "../db/rateLimit";
import { getLatestCallback, insertCallback, updateCaller, updateCallback, type CallbackRow } from "../db/queries";
import { sha256Base64Url } from "../lib/crypto";

export interface CallbackFailureDecision {
  status: "scheduled" | "failed";
  scheduled_for?: number;
}

export function callbackFailureDecision(
  attempts: number,
  now = Date.now(),
  retryDelayMs = 60_000,
): CallbackFailureDecision {
  if (attempts < 2) {
    return { status: "scheduled", scheduled_for: now + retryDelayMs };
  }
  return { status: "failed" };
}

export interface ScheduleCallbackInput {
  callerId: string;
  phoneE164: string;
  playbillId: string | null;
  scheduledFor: number;
  consentSource: "web_form" | "in_call";
  ipHash?: string;
}

export interface ScheduleCallbackResult {
  ok: boolean;
  callback?: CallbackRow;
  error?: "rate_limited" | "duplicate";
}

export async function scheduleCallback(
  env: Env,
  input: ScheduleCallbackInput,
): Promise<ScheduleCallbackResult> {
  const phoneHash = await sha256Base64Url(input.phoneE164);
  const checks = [
    {
      key: rateLimitKey(["callback", "day", "phone", phoneHash]),
      limit: Number(env.MAX_CALLBACKS_PER_PHONE_PER_DAY || 2),
    },
    {
      key: rateLimitKey(["callback", "day", "global"]),
      limit: Number(env.MAX_CALLBACKS_PER_DAY || 20),
    },
  ];
  if (input.ipHash) {
    checks.unshift({
      key: rateLimitKey(["callback", "day", "ip", input.ipHash]),
      limit: Number(env.MAX_CALLBACK_REQUESTS_PER_IP_PER_DAY || 5),
    });
  }
  const limitCheck = await checkRateLimits(createD1RateLimitStore(env.DB), checks);
  if (!limitCheck.allowed) return { ok: false, error: "rate_limited" };

  const existing = await getLatestCallback(env.DB, input.callerId);
  if (existing && existing.status === "scheduled" && existing.scheduled_for > Date.now()) {
    await updateCallback(env.DB, existing.id, {
      scheduled_for: input.scheduledFor,
    });
    await updateCaller(env.DB, input.callerId, { opening_night_status: "scheduled" });
    return { ok: true, callback: { ...existing, scheduled_for: input.scheduledFor }, error: "duplicate" };
  }

  const callback = await insertCallback(env.DB, {
    callerId: input.callerId,
    playbillId: input.playbillId,
    scheduledFor: input.scheduledFor,
    consentSource: input.consentSource,
  });
  await updateCaller(env.DB, input.callerId, { opening_night_status: "scheduled" });
  return { ok: true, callback };
}
