export interface RelaySetup {
  type: "setup";
  sessionId: string;
  accountSid: string;
  parentCallSid?: string;
  callSid: string;
  from: string;
  to: string;
  forwardedFrom?: string;
  callType?: string;
  callerName?: string;
  direction?: string;
  callStatus?: string;
  customParameters?: Record<string, string>;
  connectionType?: "initial" | "reconnect";
  reconnectAttempt?: number;
}

export interface RelayPrompt {
  type: "prompt";
  voicePrompt: string;
  lang?: string;
  last?: boolean;
  turnState?: "start" | "interim" | "end";
}

export interface RelayInterrupt {
  type: "interrupt";
  utteranceUntilInterrupt?: string;
  durationUntilInterruptMs?: number;
}

export interface RelayDtmf {
  type: "dtmf";
  digit: string;
}

export interface RelayInfo {
  type: "info";
  name: string;
  value?: unknown;
}

export interface RelayError {
  type: "error";
  description?: string;
}

export type RelayInbound =
  | RelaySetup
  | RelayPrompt
  | RelayInterrupt
  | RelayDtmf
  | RelayInfo
  | RelayError
  | { type: string; [key: string]: unknown };

export interface RelayTextMessage {
  type: "text";
  token: string;
  last?: boolean;
  interruptible?: boolean;
  preemptible?: boolean;
  lang?: string;
}

export interface RelayLanguageMessage {
  type: "language";
  ttsLanguage?: string;
  transcriptionLanguage?: string;
  ttsProvider?: string;
  voice?: string;
  transcriptionProvider?: string;
  speechModel?: string;
  hints?: string;
}

export interface RelayEndMessage {
  type: "end";
  handoffData?: string;
}

export type RelayOutbound = RelayTextMessage | RelayLanguageMessage | RelayEndMessage;

export function sendRelay(ws: WebSocket, message: RelayOutbound): void {
  if (ws.readyState !== 1) return;
  ws.send(JSON.stringify(message));
}

export function sendText(ws: WebSocket, token: string, last = false, interruptible?: boolean): void {
  sendRelay(ws, {
    type: "text",
    token,
    last,
    preemptible: true,
    ...(interruptible === undefined ? {} : { interruptible }),
  });
}

export function switchVoice(ws: WebSocket, language: "en-US" | "en-GB"): void {
  sendRelay(ws, {
    type: "language",
    ttsLanguage: language,
    transcriptionLanguage: "en-US",
  });
}

export function endRelaySession(ws: WebSocket, reason = "call-complete"): void {
  sendRelay(ws, {
    type: "end",
    handoffData: JSON.stringify({ reason }),
  });
}

export function parseRelayMessage(raw: string): RelayInbound | null {
  try {
    const parsed = JSON.parse(raw) as RelayInbound;
    if (!parsed || typeof parsed !== "object" || typeof parsed.type !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}
