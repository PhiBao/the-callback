import { z } from "zod";
import type { Env } from "../env";
import { findOrCreateCaller, getOrCreatePlaybill, recordEvent } from "../db/queries";
import { callerKeyFor } from "../lib/identity";
import { sha256Base64Url, timingSafeEqual } from "../lib/crypto";
import { scheduleCallback } from "../call/callbacks";

export const CallbackRequestSchema = z.object({
  phone: z.string().trim().regex(/^\+[1-9]\d{6,14}$/, "Use an international number with country code."),
  demoCode: z.string().min(1).max(64),
  minutes: z.coerce.number().int().min(1).max(1440).optional().default(2),
  consent: z.literal(true, { message: "Consent to one automated call is required." }),
});

export type CallbackRequest = z.infer<typeof CallbackRequestSchema>;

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
  const callerKey = await callerKeyFor(env.CALLER_HMAC_SECRET, input.phone);
  const caller = await findOrCreateCaller(env.DB, {
    callerKey,
    phoneE164: input.phone,
  });
  const playbill = await getOrCreatePlaybill(env.DB, caller.id);
  const scheduledFor = callbackSchedule(input.minutes);
  const scheduled = await scheduleCallback(env, {
    callerId: caller.id,
    phoneE164: input.phone,
    playbillId: playbill.id,
    scheduledFor,
    consentSource: "web_form",
    ipHash,
  });
  if (!scheduled.ok || !scheduled.callback) {
    return Response.json(
      { error: "We've hit today's callback limit. Try the stage door phone line instead." },
      { status: 429 },
    );
  }
  await recordEvent(env.DB, {
    callerId: caller.id,
    callId: null,
    type: "callback_requested",
    payload: { callbackId: scheduled.callback.id, minutes: input.minutes },
  });

  return Response.json(
    {
      callbackId: scheduled.callback.id,
      scheduledFor: new Date(scheduledFor).toISOString(),
    },
    { status: 201 },
  );
}
