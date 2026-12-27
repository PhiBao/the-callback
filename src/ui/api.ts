export interface PublicConfig {
  phoneNumber: string;
  play: {
    title: string;
    actor: string;
    playwright: string;
    character: string;
  };
  callbackCodeRequired: boolean;
  maxCallMinutes: number;
}

export async function fetchConfig(): Promise<PublicConfig> {
  const response = await fetch("/api/config", { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`Config request failed: ${response.status}`);
  return (await response.json()) as PublicConfig;
}

export function telHref(phoneNumber: string): string {
  return `tel:${phoneNumber.replace(/[^\d+]/g, "")}`;
}

export async function fetchPlaybill(token: string, ownerToken?: string) {
  const query = ownerToken ? `?owner=${encodeURIComponent(ownerToken)}` : "";
  const response = await fetch(`/api/playbill/${encodeURIComponent(token)}${query}`, {
    headers: { accept: "application/json" },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Playbill request failed: ${response.status}`);
  return (await response.json()) as import("../api/playbill").PublicPlaybill;
}

export async function deletePlaybill(token: string, ownerToken: string): Promise<boolean> {
  const response = await fetch(`/api/playbill/${encodeURIComponent(token)}`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ confirm: "delete", ownerToken }),
  });
  return response.ok;
}
