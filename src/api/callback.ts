import { z } from "zod";
import type { Env } from "../env";
import { checkRateLimits, createD1RateLimitStore, rateLimitKey } from "../db/rateLimit";
import {
  findOrCreateCaller,
  getOrCreatePlaybill,
  insertCallback,
  recordEvent,
  updateCaller,
} from "../db/queries";
import { callerKeyFor } from "../lib/identity";
import { sha256Base64Url } from "../lib/crypto";

export const CallbackRequestSchema = z.object({
  phone: z.string().trim().regex(/^\+[1-9]\d{6,14}$/, "Use an international number with country code."),
  demoCode: z.string().min(1).max(64),
  minutes: z.coerce.number().int().min(1).max(1440).optional().default(2),
});

export type CallbackRequest = z.infer<typeof CallbackRequestSchema>;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function callbackSchedule(minutes: number, now = Date.now()): number {
  return now + minutes * 60_000;
}

export async function handleCallback(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const origin = request.headers.get("Origin");
  if (!origin) {
    return Response.json({ error: "Origin required" }, { status: 403 });
  }
  const allowed = new Set([env.APP_ORIGIN, new URL(request.url).origin]);
  if (!allowed.has(origin)) {
    return Response.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > 8192) {
    return Response.json({ error: "Request too large" }, { status: 413 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  const parsed = CallbackRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message || "Check the phone number and try again." },
      { status: 400 },
    );
  }
  const input = parsed.data;

  if (!env.CALLBACK_DEMO_CODE || !timingSafeEqual(input.demoCode, env.CALLBACK_DEMO_CODE)) {
    return Response.json({ error: "That demo code didn't work." }, { status: 401 });
  }

  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown";
  const ipHash = await sha256Base64Url(ip);
  const phoneHash = await sha256Base64Url(input.phone);
  const limitCheck = await checkRateLimits(createD1RateLimitStore(env.DB), [
    {
      key: rateLimitKey(["callback", "day", "ip", ipHash]),
      limit: Number(env.MAX_CALLBACK_REQUESTS_PER_IP_PER_DAY || 5),
    },
    {
      key: rateLimitKey(["callback", "day", "phone", phoneHash]),
      limit: Number(env.MAX_CALLBACKS_PER_PHONE_PER_DAY || 2),
    },
    {
      key: rateLimitKey(["callback", "day", "global"]),
      limit: Number(env.MAX_CALLBACKS_PER_DAY || 20),
    },
  ]);
  if (!limitCheck.allowed) {
    return Response.json(
      { error: "We've hit today's callback limit. Try the stage door phone line instead." },
      { status: 429 },
    );
  }

  const callerKey = await callerKeyFor(env.CALLER_HMAC_SECRET, input.phone);
  const caller = await findOrCreateCaller(env.DB, {
    callerKey,
    phoneE164: input.phone,
  });
  const playbill = await getOrCreatePlaybill(env.DB, caller.id);
  const scheduledFor = callbackSchedule(input.minutes);
  const callback = await insertCallback(env.DB, {
    callerId: caller.id,
    playbillId: playbill.id,
    scheduledFor,
  });
  await updateCaller(env.DB, caller.id, { opening_night_status: "scheduled" });
  await recordEvent(env.DB, {
    callerId: caller.id,
    callId: null,
    type: "callback_requested",
    payload: { callbackId: callback.id, minutes: input.minutes },
  });

  return Response.json(
    {
      callbackId: callback.id,
      scheduledFor: new Date(scheduledFor).toISOString(),
      playbillUrl: `${env.PUBLIC_BASE_URL}/p/${playbill.id}`,
    },
    { status: 201 },
  );
}
