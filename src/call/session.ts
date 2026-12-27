import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env";
import { verifyCapability } from "../twilio/signature";
import { parseRelayMessage, sendText } from "../twilio/relay";

export class CallSession extends DurableObject<Env> {
  private callId: string | null = null;
  private mode: string = "rehearsal";
  private callSid: string | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const callId = url.searchParams.get("call");
    const token = url.searchParams.get("token");
    const mode = url.searchParams.get("mode") || "rehearsal";

    if (!callId || !(await verifyCapability(this.env.CALLER_HMAC_SECRET, callId, token))) {
      return new Response("Invalid call capability", { status: 403 });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    this.callId = callId;
    this.mode = mode;

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    server.accept();

    server.addEventListener("message", (event) => {
      void this.onMessage(server, event.data);
    });
    server.addEventListener("close", () => {
      console.log(
        JSON.stringify({
          event: "relay_closed",
          callId: this.callId,
          callSid: this.callSid,
          mode: this.mode,
        }),
      );
    });
    server.addEventListener("error", (event) => {
      console.error(
        JSON.stringify({
          event: "relay_socket_error",
          callId: this.callId,
          callSid: this.callSid,
          error: String((event as ErrorEvent).message || "unknown"),
        }),
      );
    });

    return new Response(null, { status: 101, webSocket: client });
  }

  private async onMessage(ws: WebSocket, raw: unknown): Promise<void> {
    if (typeof raw !== "string") return;
    const message = parseRelayMessage(raw);
    if (!message) return;

    if (message.type === "setup") {
      this.callSid = typeof message.callSid === "string" ? message.callSid : null;
      console.log(
        JSON.stringify({
          event: "relay_setup",
          callId: this.callId,
          callSid: this.callSid,
          sessionId: message.sessionId,
          mode: this.mode,
          direction: message.direction,
          connectionType: message.connectionType || "initial",
        }),
      );
      sendText(ws, "Stage door. This is Julian. Can you hear me?", true);
      return;
    }

    if (message.type === "prompt") {
      if (message.last === false) return;
      const heard = typeof message.voicePrompt === "string" ? message.voicePrompt : "";
      console.log(
        JSON.stringify({
          event: "relay_prompt",
          callId: this.callId,
          chars: heard.length,
          mode: this.mode,
        }),
      );
      sendText(ws, "I heard you. Good.", true);
      return;
    }

    if (message.type === "interrupt") {
      console.log(JSON.stringify({ event: "relay_interrupt", callId: this.callId }));
      return;
    }

    if (message.type === "error") {
      console.error(
        JSON.stringify({
          event: "relay_error",
          callId: this.callId,
          description: message.description,
        }),
      );
    }
  }
}
