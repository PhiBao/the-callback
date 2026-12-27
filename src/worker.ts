import type { Env, ExecutionContext } from "./env";
import { signCapability, validateTwilioSignature } from "./twilio/signature";
import { buildRelayTwiML } from "./twilio/twiml";
import {
  claimDueCallbacks,
  findOrCreateCaller,
  getCallByTwilioSid,
  getCallbackByTwilioSid,
  getCallerById,
  getOrCreatePlaybill,
  insertCall,
  recordEvent,
  updateCallback,
  updateCaller,
} from "./db/queries";
import { callerKeyFor, isPhoneIdentifier } from "./lib/identity";
import { placeOutboundCall } from "./twilio/outbound";
import { callbackFailureDecision } from "./call/callbacks";
import { getPublicConfig } from "./api/config";
import { handleVoiceToken } from "./api/voiceToken";
import { handlePlaybill } from "./api/playbill";
import { handleCallback } from "./api/callback";
import { handleProof } from "./api/proof";
import { checkRateLimits, createD1RateLimitStore, rateLimitKey } from "./db/rateLimit";
import { sha256Base64Url } from "./lib/crypto";

export { CallSession } from "./call/session";

function buildCommit(env: Env): string {
  return env.BUILD_ID || "dev";
}

function formToObject(form: FormData): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") params[key] = value;
  }
  return params;
}

function publicOrigin(request: Request, env: Env): string {
  const configured = env.PUBLIC_BASE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  return new URL(request.url).origin;
}

function publicUrl(request: Request, env: Env): string {
  const url = new URL(request.url);
  return `${publicOrigin(request, env)}${url.pathname}${url.search}`;
}

function websocketUrlFrom(request: Request, env: Env): string {
  const base = publicOrigin(request, env).replace(/^http/, "ws");
  const url = new URL(request.url);
  return `${base}${url.pathname}${url.search}`;
}

async function processDueCallbacks(env: Env): Promise<void> {
  const due = await claimDueCallbacks(env.DB, Date.now(), 5);
  for (const callback of due) {
    const caller = await getCallerById(env.DB, callback.caller_id);
    if (!caller?.phone_e164) {
      await updateCallback(env.DB, callback.id, {
        status: "failed",
        last_error: "caller has no phone number",
      });
      continue;
    }
    if (caller.opening_night_status === "done") {
      await updateCallback(env.DB, callback.id, {
        status: "cancelled",
        last_error: "opening night already completed",
      });
      continue;
    }
    try {
      const result = await placeOutboundCall(env, {
        to: caller.phone_e164,
        callbackId: callback.id,
      });
      await updateCallback(env.DB, callback.id, {
        status: "called",
        twilio_call_sid: result.sid,
        last_error: null,
      });
      await recordEvent(env.DB, {
        callerId: caller.id,
        callId: null,
        type: "callback_placed",
        payload: { callbackId: callback.id, callSid: result.sid },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const decision = callbackFailureDecision(callback.attempts, Date.now());
      await updateCallback(env.DB, callback.id, {
        status: decision.status,
        ...(decision.scheduled_for ? { scheduled_for: decision.scheduled_for } : {}),
        last_error: message,
      });
      await recordEvent(env.DB, {
        callerId: caller.id,
        callId: null,
        type: "callback_failed",
        payload: { callbackId: callback.id, error: message, attempts: callback.attempts },
      });
    }
  }
}

export default {
  async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(processDueCallbacks(env));
  },

  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        commit: buildCommit(env),
        time: new Date().toISOString(),
      });
    }

    if (url.pathname === "/twilio/voice" && request.method === "POST") {
      const form = await request.formData();
      const params = formToObject(form);
      const signature = request.headers.get("X-Twilio-Signature");
      const valid = await validateTwilioSignature(
        env.TWILIO_AUTH_TOKEN,
        publicUrl(request, env),
        params,
        signature,
      );
      if (!valid) {
        return new Response("Forbidden", { status: 403 });
      }

      const mode = url.searchParams.get("mode") === "opening" ? "opening" : "rehearsal";
      const from = (params.From || "").trim();
      const to = (params.To || "").trim();
      const callSid = (params.CallSid || "").trim();
      const directionRaw = (params.Direction || "inbound").trim();
      const direction: "inbound" | "outbound" = directionRaw.startsWith("outbound")
        ? "outbound"
        : "inbound";

      const identifier = mode === "opening" ? to : from;
      if (!identifier) return new Response("Missing caller", { status: 400 });

      const callerKey = await callerKeyFor(env.CALLER_HMAC_SECRET, identifier);
      const callerHash = await sha256Base64Url(identifier);
      const callLimit = await checkRateLimits(createD1RateLimitStore(env.DB), [
        {
          key: rateLimitKey(["call", "day", "global"]),
          limit: Number(env.MAX_CALLS_PER_DAY || 60),
        },
        {
          key: rateLimitKey(["call", "day", "caller", callerHash]),
          limit: Number(env.MAX_CALLS_PER_CALLER_PER_DAY || 6),
        },
      ]);
      if (!callLimit.allowed) {
        return new Response(
          '<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="alice">The stage is dark for tonight. Try again tomorrow.</Say><Hangup/></Response>',
          { status: 200, headers: { "content-type": "text/xml; charset=utf-8" } },
        );
      }
      const phone = isPhoneIdentifier(identifier) ? identifier : null;
      const caller = await findOrCreateCaller(env.DB, {
        callerKey,
        phoneE164: phone,
      });
      await getOrCreatePlaybill(env.DB, caller.id);
      await updateCaller(env.DB, caller.id, { last_call_at: Date.now() });

      const existing = callSid ? await getCallByTwilioSid(env.DB, callSid) : null;
      const call =
        existing ??
        (await insertCall(env.DB, {
          callerId: caller.id,
          twilioCallSid: callSid || null,
          direction,
          mode,
        }));
      const callId = call.id;
      const token = await signCapability(env.CALLER_HMAC_SECRET, callId);
      const origin = publicOrigin(request, env);
      const wsUrl = `${origin.replace(/^http/, "ws")}/ws?call=${encodeURIComponent(callId)}&token=${encodeURIComponent(token)}&mode=${mode}`;
      const twiml = buildRelayTwiML({
        wsUrl,
        actionUrl: `${origin}/twilio/connect-end`,
        callId,
        token,
        mode,
      });
      return new Response(twiml, {
        status: 200,
        headers: { "content-type": "text/xml; charset=utf-8" },
      });
    }

    if (url.pathname === "/ws") {
      const signature = request.headers.get("X-Twilio-Signature");
      const wsUrl = websocketUrlFrom(request, env);
      const valid = await validateTwilioSignature(
        env.TWILIO_AUTH_TOKEN,
        wsUrl,
        {},
        signature,
      );
      if (!valid) {
        return new Response("Forbidden", { status: 403 });
      }
      const callId = url.searchParams.get("call");
      if (!callId) return new Response("Missing call", { status: 400 });
      const id = env.CALL_SESSION.idFromName(callId);
      return env.CALL_SESSION.get(id).fetch(request);
    }

    if (url.pathname === "/twilio/connect-end" && request.method === "POST") {
      const form = await request.formData();
      const params = formToObject(form);
      const signature = request.headers.get("X-Twilio-Signature");
      const valid = await validateTwilioSignature(
        env.TWILIO_AUTH_TOKEN,
        publicUrl(request, env),
        params,
        signature,
      );
      if (!valid) return new Response("Forbidden", { status: 403 });
      return new Response("<Response/>", {
        status: 200,
        headers: { "content-type": "text/xml; charset=utf-8" },
      });
    }

    if (url.pathname === "/twilio/status" && request.method === "POST") {
      const form = await request.formData();
      const params = formToObject(form);
      const signature = request.headers.get("X-Twilio-Signature");
      const valid = await validateTwilioSignature(
        env.TWILIO_AUTH_TOKEN,
        publicUrl(request, env),
        params,
        signature,
      );
      if (!valid) return new Response("Forbidden", { status: 403 });
      const callSid = (params.CallSid || "").trim();
      const callStatus = (params.CallStatus || "").trim().toLowerCase();
      if (callSid) {
        const callback = await getCallbackByTwilioSid(env.DB, callSid);
        if (callback) {
          const failedStatuses = new Set(["no-answer", "busy", "failed", "canceled", "cancelled"]);
          if (failedStatuses.has(callStatus)) {
            await updateCallback(env.DB, callback.id, {
              status: "failed",
              last_error: `twilio_status:${callStatus}`,
            });
            await updateCaller(env.DB, callback.caller_id, { opening_night_status: "failed" });
          } else if (callStatus === "completed") {
            const caller = await getCallerById(env.DB, callback.caller_id);
            if (caller?.opening_night_status === "called") {
              await updateCaller(env.DB, callback.caller_id, { opening_night_status: "done" });
            }
          }
          await recordEvent(env.DB, {
            callerId: callback.caller_id,
            callId: null,
            type: "twilio_status",
            payload: { callbackId: callback.id, callSid, callStatus },
          });
        }
      }
      return new Response("<Response/>", {
        status: 200,
        headers: { "content-type": "text/xml; charset=utf-8" },
      });
    }

    if (url.pathname === "/api/config" && request.method === "GET") {
      return Response.json(getPublicConfig(env));
    }

    if (url.pathname === "/api/voice-token" && request.method === "GET") {
      return handleVoiceToken(request, env);
    }

    const playbillMatch = url.pathname.match(/^\/api\/playbill\/([A-Za-z0-9_-]+)$/);
    if (playbillMatch) {
      return handlePlaybill(request, env, playbillMatch[1]);
    }

    if (url.pathname === "/api/callback" && request.method === "POST") {
      return handleCallback(request, env);
    }

    if (url.pathname === "/api/proof" && request.method === "GET") {
      return handleProof();
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("The Callback is warming up.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },
};
