import type { Env } from "../env";

export function getPublicConfig(env: Env) {
  return {
    phoneNumber: env.TWILIO_PHONE_NUMBER,
    play: {
      title: "The Second Hand",
      actor: "Julian Marsh",
      playwright: "Julian Marsh",
      character: "Elias Ward",
    },
    callbackCodeRequired: true,
    maxCallMinutes: Number(env.MAX_CALL_MINUTES || 7),
  };
}
