import type { Env, ExecutionContext } from "./env";
import { signCapability, validateTwilioSignature } from "./twilio/signature";
import { buildRelayTwiML } from "./twilio/twiml";

export { CallSession } from "./call/session";

const BUILD_COMMIT = "dev";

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

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        commit: BUILD_COMMIT,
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
        console.log("twilio_signature_invalid", {
          signedUrl: publicUrl(request, env),
          requestUrl: request.url,
        });
        return new Response("Forbidden", { status: 403 });
      }

      const callId = crypto.randomUUID();
      const token = await signCapability(env.CALLER_HMAC_SECRET, callId);
      const origin = publicOrigin(request, env);
      const wsUrl = `${origin.replace(/^http/, "ws")}/ws?call=${encodeURIComponent(callId)}&token=${encodeURIComponent(token)}&mode=rehearsal`;
      const twiml = buildRelayTwiML({
        wsUrl,
        actionUrl: `${origin}/twilio/connect-end`,
        callId,
        token,
        mode: "rehearsal",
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

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("The Callback is warming up.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  },
};
