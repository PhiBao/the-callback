import { hmacSha256Base64Url } from "./crypto";

export async function callerKeyFor(secret: string, identifier: string): Promise<string> {
  return hmacSha256Base64Url(secret, `caller:${identifier.trim().toLowerCase()}`);
}

export function normalizeIdentifier(value: string): string {
  return value.trim();
}

export function isPhoneIdentifier(value: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(value.trim());
}
