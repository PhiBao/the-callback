import type { Env } from "../env";
import { consumeRateLimit, createD1RateLimitStore, rateLimitKey } from "../db/rateLimit";
import { sha256Base64Url } from "../lib/crypto";
import { mintVoiceToken } from "../twilio/voiceToken";

export async function handleVoiceToken(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }
  if (!env.TWILIO_TWIML_APP_SID) {
    return Response.json(
      { error: "Browser calling is not configured. Use the stage door phone number." },
      { status: 503 },
    );
  }

  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown";
  const ipHash = await sha256Base64Url(ip);
  const limit = await consumeRateLimit(
    createD1RateLimitStore(env.DB),
    rateLimitKey(["voice-token", "ip", ipHash]),
    20,
  );
  if (!limit.allowed) {
    return Response.json(
      { error: "Too many browser call requests today. Use the stage door phone number." },
      { status: 429 },
    );
  }

  const url = new URL(request.url);
  const identity = url.searchParams.get("identity") || undefined;
  try {
    const result = await mintVoiceToken(env, identity);
    return Response.json(result, {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : "Could not create a browser call token.",
      },
      { status: 500 },
    );
  }
}
