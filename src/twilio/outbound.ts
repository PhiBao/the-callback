import type { Env } from "../env";

function basicAuth(env: Env): string {
  return btoa(`${env.TWILIO_API_KEY_SID}:${env.TWILIO_API_KEY_SECRET}`);
}

export interface TwilioCallResult {
  sid: string;
  status: string;
}

export async function placeOutboundCall(
  env: Env,
  input: { to: string; callbackId: string },
): Promise<TwilioCallResult> {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Calls.json`;
  const body = new URLSearchParams({
    To: input.to,
    From: env.TWILIO_PHONE_NUMBER,
    Url: `${env.PUBLIC_BASE_URL}/twilio/voice?mode=opening&cb=${encodeURIComponent(input.callbackId)}`,
    Method: "POST",
    Timeout: "30",
    StatusCallback: `${env.PUBLIC_BASE_URL}/twilio/status`,
    StatusCallbackMethod: "POST",
  });
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth(env)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "the-callback/0.1",
    },
    body,
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Twilio Calls API ${response.status}: ${text.slice(0, 200)}`);
  }
  const payload = (await response.json()) as { sid?: string; status?: string };
  if (!payload.sid) throw new Error("Twilio Calls API returned no call SID");
  return { sid: payload.sid, status: payload.status || "queued" };
}

export async function sendSms(
  env: Env,
  input: { to: string; body: string },
): Promise<{ sid: string; status: string }> {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
  const body = new URLSearchParams({
    To: input.to,
    From: env.TWILIO_PHONE_NUMBER,
    Body: input.body,
  });
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth(env)}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "the-callback/0.1",
    },
    body,
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Twilio Messages API ${response.status}: ${text.slice(0, 200)}`);
  }
  const payload = (await response.json()) as { sid?: string; status?: string };
  if (!payload.sid) throw new Error("Twilio Messages API returned no message SID");
  return { sid: payload.sid, status: payload.status || "queued" };
}
