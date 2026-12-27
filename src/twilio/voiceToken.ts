import type { Env } from "../env";
import { randomId } from "../lib/crypto";

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

export interface VoiceTokenResult {
  token: string;
  identity: string;
  expiresAt: number;
}

export async function mintVoiceToken(
  env: Pick<Env, "TWILIO_ACCOUNT_SID" | "TWILIO_API_KEY_SID" | "TWILIO_API_KEY_SECRET" | "TWILIO_TWIML_APP_SID">,
  identity?: string,
): Promise<VoiceTokenResult> {
  if (!env.TWILIO_TWIML_APP_SID) {
    throw new Error("TWILIO_TWIML_APP_SID is not configured");
  }
  const now = Math.floor(Date.now() / 1000);
  const exp = now + 3600;
  const normalizedIdentity =
    identity && /^web_[a-f0-9]{12}$/.test(identity) ? identity : `web_${randomId().replace(/-/g, "").slice(0, 12)}`;

  const header = { alg: "HS256", typ: "JWT", cty: "twilio-fpa;v=1" };
  const payload = {
    jti: randomId(),
    iat: now,
    iss: env.TWILIO_API_KEY_SID,
    sub: env.TWILIO_ACCOUNT_SID,
    exp,
    grants: {
      identity: normalizedIdentity,
      voice: {
        outgoing: {
          application_sid: env.TWILIO_TWIML_APP_SID,
        },
      },
    },
  };

  const unsigned = `${base64UrlJson(header)}.${base64UrlJson(payload)}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.TWILIO_API_KEY_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(unsigned),
  );
  const token = `${unsigned}.${base64Url(new Uint8Array(signature))}`;
  return { token, identity: normalizedIdentity, expiresAt: exp };
}
