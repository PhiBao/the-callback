import { describe, expect, it } from "vitest";
import { mintVoiceToken } from "../src/twilio/voiceToken";

const env = {
  TWILIO_ACCOUNT_SID: "AC00000000000000000000000000000000",
  TWILIO_API_KEY_SID: "SK00000000000000000000000000000000",
  TWILIO_API_KEY_SECRET: "test-secret",
  TWILIO_TWIML_APP_SID: "AP00000000000000000000000000000000",
};

function decodePart(part: string): unknown {
  const padded = part.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (part.length % 4)) % 4);
  return JSON.parse(atob(padded));
}

describe("Twilio Voice access token", () => {
  it("mints an HS256 token with the Twilio voice grant", async () => {
    const result = await mintVoiceToken(env, "web_abcdef123456");
    expect(result.identity).toBe("web_abcdef123456");
    const parts = result.token.split(".");
    expect(parts).toHaveLength(3);
    expect(decodePart(parts[0])).toEqual({ alg: "HS256", typ: "JWT", cty: "twilio-fpa;v=1" });
    const payload = decodePart(parts[1]) as Record<string, unknown>;
    expect(payload.iss).toBe(env.TWILIO_API_KEY_SID);
    expect(payload.sub).toBe(env.TWILIO_ACCOUNT_SID);
    expect(payload.grants).toEqual({
      identity: "web_abcdef123456",
      voice: { outgoing: { application_sid: env.TWILIO_TWIML_APP_SID } },
    });
    expect(typeof payload.exp).toBe("number");
  });

  it("generates a safe identity when none is supplied", async () => {
    const result = await mintVoiceToken(env);
    expect(result.identity).toMatch(/^web_[a-f0-9]{12}$/);
  });

  it("rejects a missing TwiML App", async () => {
    await expect(mintVoiceToken({ ...env, TWILIO_TWIML_APP_SID: undefined })).rejects.toThrow(
      "TWILIO_TWIML_APP_SID",
    );
  });
});
