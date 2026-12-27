import { describe, expect, it } from "vitest";
import { handleCallback } from "../src/api/callback";
import { buildRelayTwiML } from "../src/twilio/twiml";
import type { Env } from "../src/env";

const fakeEnv = {
  APP_ORIGIN: "https://callback.example.com",
  CALLBACK_DEMO_CODE: "DEMO1234",
  PUBLIC_BASE_URL: "https://callback.example.com",
} as unknown as Env;

describe("callback endpoint guardrails", () => {
  it("rejects a request without an Origin", async () => {
    const request = new Request("https://callback.example.com/api/callback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phone: "+14155550123", demoCode: "DEMO1234" }),
    });
    const response = await handleCallback(request, fakeEnv);
    expect(response.status).toBe(403);
  });

  it("rejects a cross-origin request", async () => {
    const request = new Request("https://callback.example.com/api/callback", {
      method: "POST",
      headers: { "content-type": "application/json", Origin: "https://evil.example" },
      body: JSON.stringify({ phone: "+14155550123", demoCode: "DEMO1234" }),
    });
    const response = await handleCallback(request, fakeEnv);
    expect(response.status).toBe(403);
  });

  it("rejects an oversized request", async () => {
    const request = new Request("https://callback.example.com/api/callback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Origin: "https://callback.example.com",
        "content-length": "9000",
      },
      body: "{}",
    });
    const response = await handleCallback(request, fakeEnv);
    expect(response.status).toBe(413);
  });

  it("rejects invalid JSON", async () => {
    const request = new Request("https://callback.example.com/api/callback", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        Origin: "https://callback.example.com",
      },
      body: "not json",
    });
    const response = await handleCallback(request, fakeEnv);
    expect(response.status).toBe(400);
  });
});

describe("TwiML escaping", () => {
  it("escapes untrusted values in attributes and parameters", () => {
    const xml = buildRelayTwiML({
      wsUrl: 'wss://example.com/ws?x="><script>',
      actionUrl: "https://example.com/action?a=1&b=2",
      callId: 'call"><Parameter name="evil" value="1"',
      token: "tok&en",
      mode: "rehearsal",
    });
    expect(xml).not.toContain("<script>");
    expect(xml).not.toContain('call"><Parameter');
    expect(xml).toContain("&amp;");
    expect(xml).toContain("&quot;");
  });
});
