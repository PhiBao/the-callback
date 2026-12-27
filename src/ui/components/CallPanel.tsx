import { useEffect, useRef, useState } from "react";
import { Device, type Call } from "@twilio/voice-sdk";
import { fetchConfig, telHref, type PublicConfig } from "../api";

type CallStatus =
  | "idle"
  | "requesting-token"
  | "connecting"
  | "on-line"
  | "ended"
  | "mic-blocked"
  | "error";

const IDENTITY_KEY = "callback_browser_identity";

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function CallPanel() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [status, setStatus] = useState<CallStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const deviceRef = useRef<Device | null>(null);
  const callRef = useRef<Call | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    fetchConfig()
      .then(setConfig)
      .catch(() => setConfig(null));
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      callRef.current?.disconnect();
      deviceRef.current?.destroy();
      deviceRef.current = null;
      callRef.current = null;
    };
  }, []);

  function startTimer() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    setElapsed(0);
    timerRef.current = window.setInterval(() => setElapsed((value) => value + 1), 1000);
  }

  function stopTimer() {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
  }

  async function startCall() {
    if (status === "requesting-token" || status === "connecting" || status === "on-line") return;
    setError(null);
    setMuted(false);
    setStatus("requesting-token");

    try {
      const storedIdentity = window.localStorage.getItem(IDENTITY_KEY) || "";
      const query = storedIdentity ? `?identity=${encodeURIComponent(storedIdentity)}` : "";
      const response = await fetch(`/api/voice-token${query}`, {
        headers: { accept: "application/json" },
      });
      const payload = (await response.json()) as {
        token?: string;
        identity?: string;
        error?: string;
      };
      if (!response.ok || !payload.token) {
        throw new Error(payload.error || "Could not open the browser line.");
      }
      if (payload.identity) window.localStorage.setItem(IDENTITY_KEY, payload.identity);

      setStatus("connecting");
      const device = new Device(payload.token);
      deviceRef.current = device;
      device.on("error", (deviceError) => {
        const errorRecord = deviceError as unknown as {
          message?: string;
          code?: number | string;
          error?: { message?: string };
        };
        const message = String(
          errorRecord?.message ||
            errorRecord?.error?.message ||
            errorRecord?.code ||
            deviceError ||
            "Browser call error",
        );
        setError(message);
        setStatus(/microphone|permission|media/i.test(message) ? "mic-blocked" : "error");
      });

      const call = await device.connect({ params: { mode: "browser" } });
      callRef.current = call;
      call.on("accept", () => {
        setStatus("on-line");
        startTimer();
      });
      call.on("disconnect", () => {
        stopTimer();
        setStatus("ended");
        device.destroy();
        deviceRef.current = null;
        callRef.current = null;
      });
      call.on("cancel", () => {
        stopTimer();
        setStatus("ended");
        device.destroy();
        deviceRef.current = null;
        callRef.current = null;
      });
      call.on("reject", () => {
        stopTimer();
        setStatus("ended");
        device.destroy();
        deviceRef.current = null;
        callRef.current = null;
      });
      call.on("error", (callError) => {
        setError(String(callError?.message || callError || "Browser call error"));
        setStatus("error");
      });
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : String(caught);
      setError(message);
      setStatus(/microphone|permission|media|NotAllowed/i.test(message) ? "mic-blocked" : "error");
      deviceRef.current?.destroy();
      deviceRef.current = null;
    }
  }

  function toggleMute() {
    const call = callRef.current;
    if (!call) return;
    const next = !muted;
    call.mute(next);
    setMuted(next);
  }

  function endCall() {
    stopTimer();
    callRef.current?.disconnect();
    deviceRef.current?.destroy();
    deviceRef.current = null;
    callRef.current = null;
    setStatus("ended");
  }

  const busy = status === "requesting-token" || status === "connecting" || status === "on-line";

  return (
    <section className="call-panel" aria-labelledby="call-panel-title">
      <div className="call-panel__head">
        <div>
          <p className="eyebrow">Stage door intercom</p>
          <h1 id="call-panel-title" className="section-title section-title--small">
            Call Julian
          </h1>
        </div>
        <span className={`call-status call-status--${status}`} role="status" aria-live="polite">
          {status === "idle" && "Ready"}
          {status === "requesting-token" && "Opening the line…"}
          {status === "connecting" && "Connecting…"}
          {status === "on-line" && `On the line · ${formatElapsed(elapsed)}`}
          {status === "ended" && "Call ended"}
          {status === "mic-blocked" && "Microphone blocked"}
          {status === "error" && "Call failed"}
        </span>
      </div>

      <div className={`call-orb${status === "on-line" ? " call-orb--live" : ""}`} aria-hidden="true">
        <span className="call-orb__pulse" />
        <span className="call-orb__label">{status === "on-line" ? "LIVE" : "STAGE"}</span>
      </div>

      <p className="call-panel__hint">
        {status === "on-line"
          ? "Julian can hear you. Speak naturally; interrupt him if you want."
          : "Microphone required. Three to five minutes. No account."}
      </p>

      <div className="call-panel__controls">
        {!busy ? (
          <button className="button button--primary" type="button" onClick={startCall}>
            {status === "ended" || status === "error" || status === "mic-blocked"
              ? "Call again"
              : "Start call"}
          </button>
        ) : (
          <>
            <button className="button button--ghost" type="button" onClick={toggleMute}>
              {muted ? "Unmute" : "Mute"}
            </button>
            <button className="button button--primary" type="button" onClick={endCall}>
              End call
            </button>
          </>
        )}
      </div>

      {error || status === "mic-blocked" ? (
        <div className="notice notice--error call-panel__error" role="alert">
          <p>
            {status === "mic-blocked"
              ? "Your browser blocked the microphone. Allow microphone access, then try again."
              : "The browser could not open the stage door. Check your microphone permission and try again, or call the number below."}
          </p>
          {config ? (
            <p>
              You can still call the stage door at{" "}
              <a className="phone-actions__number" href={telHref(config.phoneNumber)}>
                {config.phoneNumber}
              </a>
              .
            </p>
          ) : null}
          <p className="call-panel__technical">Technical detail: {error || status}</p>
        </div>
      ) : null}

      <div className="call-panel__note">
        <p className="eyebrow">What to try</p>
        <p>
          Say yes, listen to the scene, then give Julian one note. Try “play the refrain softer” or
          “don&apos;t rush the ending.” Call back and listen for the note.
        </p>
      </div>

      <p className="call-panel__privacy">
        Julian is a fictional AI character. No account needed. We do not store call recordings;
        Twilio processes the call audio. This browser remembers this browser; the phone line
        remembers a phone number separately.
      </p>
    </section>
  );
}
