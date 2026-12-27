import { useState, type FormEvent } from "react";

interface CallbackSuccess {
  scheduledFor: string;
  playbillUrl: string;
}

export function CallbackForm() {
  const [phone, setPhone] = useState("");
  const [minutes, setMinutes] = useState("2");
  const [demoCode, setDemoCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState<CallbackSuccess | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!consent) {
      setStatus("error");
      setMessage("Please confirm you consent to one automated test call.");
      return;
    }
    setStatus("submitting");
    setMessage(null);
    setSuccess(null);
    try {
      const response = await fetch("/api/callback", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ phone, demoCode, minutes: Number(minutes) }),
      });
      const payload = (await response.json()) as Partial<CallbackSuccess> & { error?: string };
      if (!response.ok) {
        setStatus("error");
        setMessage(payload.error || "Could not schedule the callback.");
        return;
      }
      setSuccess({
        scheduledFor: payload.scheduledFor || "",
        playbillUrl: payload.playbillUrl || "",
      });
      setStatus("success");
    } catch {
      setStatus("error");
      setMessage("Could not reach the stage door. Try again.");
    }
  }

  return (
    <section id="callback" className="callback-section" aria-labelledby="callback-title">
      <div className="callback-section__copy">
        <p className="eyebrow">Opening-night callback</p>
        <h2 id="callback-title" className="section-title section-title--small">
          Have Julian call you.
        </h2>
        <p>
          Give a number, pick a time, and Julian will ring you for opening night. The call is a real
          outbound phone call. One automated call per request; standard call rates may apply.
        </p>
        <p className="callback-section__note">
          Demo code is provided in the submission testing instructions. Never share a real code
          publicly.
        </p>
      </div>

      <form className="callback-form" onSubmit={submit}>
        <label className="field">
          <span>Phone number with country code</span>
          <input
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+1 415 555 0123"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>When should Julian call?</span>
          <select name="minutes" value={minutes} onChange={(event) => setMinutes(event.target.value)}>
            <option value="2">In 2 minutes</option>
            <option value="5">In 5 minutes</option>
            <option value="10">In 10 minutes</option>
          </select>
        </label>

        <label className="field">
          <span>Demo code</span>
          <input
            name="demoCode"
            type="password"
            autoComplete="off"
            value={demoCode}
            onChange={(event) => setDemoCode(event.target.value)}
            required
          />
        </label>

        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
            required
          />
          <span>I consent to receive one automated call from The Callback for testing.</span>
        </label>

        <button className="button button--primary" type="submit" disabled={status === "submitting"}>
          {status === "submitting" ? "Scheduling…" : "Have Julian call me"}
        </button>

        {status === "error" && message ? (
          <p className="form-message form-message--error" role="alert">
            {message}
          </p>
        ) : null}
        {status === "success" && success ? (
          <div className="form-message form-message--success" role="status">
            <p>
              Julian will call at{" "}
              {new Date(success.scheduledFor).toLocaleTimeString(undefined, {
                hour: "numeric",
                minute: "2-digit",
              })}
              .
            </p>
            {success.playbillUrl ? (
              <a href={success.playbillUrl.replace(/^https?:\/\/[^/]+/, "")}>
                Open your playbill
              </a>
            ) : null}
          </div>
        ) : null}
      </form>
    </section>
  );
}
