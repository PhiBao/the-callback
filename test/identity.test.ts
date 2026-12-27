import { describe, expect, it } from "vitest";
import { callerKeyFor, isPhoneIdentifier } from "../src/lib/identity";

describe("caller identity", () => {
  it("is stable and case-insensitive", async () => {
    const a = await callerKeyFor("secret", "+14155550123");
    const b = await callerKeyFor("secret", "+14155550123");
    const c = await callerKeyFor("secret", "client:web_ABC");
    const d = await callerKeyFor("secret", "CLIENT:WEB_abc");
    expect(a).toBe(b);
    expect(c).toBe(d);
    expect(a).not.toBe(c);
  });

  it("recognizes E.164 phone identifiers only", () => {
    expect(isPhoneIdentifier("+14155550123")).toBe(true);
    expect(isPhoneIdentifier("client:web_abcdef123456")).toBe(false);
    expect(isPhoneIdentifier("555-0100")).toBe(false);
  });
});
