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
