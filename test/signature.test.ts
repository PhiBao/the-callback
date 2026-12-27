import { describe, expect, it } from "vitest";
import {
  hmacSha1Base64,
  signCapability,
  twilioSignaturePayload,
  validateTwilioSignature,
  verifyCapability,
} from "../src/twilio/signature";

const authToken = "12345";
const url = "https://mycompany.com/myapp";
const params = {
  CallSid: "CA1234567890ABCDE",
  Caller: "+12349013030",
  Digits: "1234",
  From: "+12349013030",
  To: "+18005551212",
};

describe("twilio signature validation", () => {
  it("sorts parameters and appends them to the exact URL", () => {
    expect(twilioSignaturePayload(url, params)).toBe(
      "https://mycompany.com/myappCallSidCA1234567890ABCDECaller+12349013030Digits1234From+12349013030To+18005551212",
    );
  });

  it("validates a signature computed with the same algorithm", async () => {
    const expected = await hmacSha1Base64(authToken, twilioSignaturePayload(url, params));
    expect(expected).toBe("3KI2uRuYyAdhZIJXcpU0izDUzWI=");
    await expect(validateTwilioSignature(authToken, url, params, expected)).resolves.toBe(true);
  });

  it("rejects a wrong signature and missing signature", async () => {
    const expected = await hmacSha1Base64(authToken, twilioSignaturePayload(url, params));
    await expect(validateTwilioSignature(authToken, url, params, `${expected}x`)).resolves.toBe(
      false,
    );
    await expect(validateTwilioSignature(authToken, url, params, null)).resolves.toBe(false);
  });

  it("changes when a parameter or URL changes", async () => {
    const expected = await hmacSha1Base64(authToken, twilioSignaturePayload(url, params));
    await expect(
      validateTwilioSignature(authToken, `${url}?x=1`, params, expected),
    ).resolves.toBe(false);
    await expect(
      validateTwilioSignature(authToken, url, { ...params, Digits: "9999" }, expected),
    ).resolves.toBe(false);
  });

  it("signs and verifies call capabilities", async () => {
    const token = await signCapability("secret", "call-123");
    await expect(verifyCapability("secret", "call-123", token)).resolves.toBe(true);
    await expect(verifyCapability("secret", "call-124", token)).resolves.toBe(false);
    await expect(verifyCapability("other", "call-123", token)).resolves.toBe(false);
  });
});
