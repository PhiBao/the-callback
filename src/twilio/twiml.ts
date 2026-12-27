export const JULIAN_VOICE = "UgBBYS2sOqTuMpoF3BR0-v4";
export const ELIAS_VOICE = "Fahco4VZzobUeiPqni1S-v4";

export type RelayMode = "rehearsal" | "opening";

export interface RelayTwiMLInput {
  wsUrl: string;
  actionUrl: string;
  callId: string;
  token: string;
  mode: RelayMode;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildRelayTwiML(input: RelayTwiMLInput): string {
  const wsUrl = escapeXml(input.wsUrl);
  const actionUrl = escapeXml(input.actionUrl);
  const callId = escapeXml(input.callId);
  const mode = escapeXml(input.mode);
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect action="${actionUrl}">
    <ConversationRelay
      url="${wsUrl}"
      welcomeGreeting="Stage door."
      welcomeGreetingInterruptible="none"
      language="en-US"
      ttsProvider="ElevenLabs"
      voice="${JULIAN_VOICE}"
      transcriptionProvider="Deepgram"
      speechModel="nova-3-general"
      interruptible="any"
      interruptSensitivity="medium"
      speechTimeout="auto"
      turnDetection="true"
      turnMinSilence="400"
      eotThreshold="0.8"
      dtmfDetection="true"
      reportInputDuringAgentSpeech="dtmf"
      ignoreBackchannel="true"
      echoPromptFiltering="true"
      applicationReconnect="true"
      events="tokens-played config-updated"
      hints="Julian,Elias,The Second Hand,Ward and Son,refrain,opening night"
    >
      <Language code="en-US" ttsProvider="ElevenLabs" voice="${JULIAN_VOICE}" transcriptionProvider="Deepgram" speechModel="nova-3-general" />
      <Language code="en-GB" ttsProvider="ElevenLabs" voice="${ELIAS_VOICE}" transcriptionProvider="Deepgram" speechModel="nova-3-general" />
      <Parameter name="callId" value="${callId}" />
      <Parameter name="mode" value="${mode}" />
    </ConversationRelay>
  </Connect>
</Response>`;
}
