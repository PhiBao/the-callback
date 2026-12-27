import { useEffect, useState } from "react";
import type { PublicPlaybill } from "../../api/playbill";
import { deletePlaybill, fetchPlaybill } from "../api";
import { Footer } from "../components/Footer";
import { Masthead } from "../components/Masthead";
import { NoteLedger } from "../components/NoteLedger";
import { navigate, usePath } from "../router";

function formatDate(value: string | null): string {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

export function PlaybillPage() {
  const path = usePath();
  const token = path.startsWith("/p/") ? decodeURIComponent(path.slice(3)) : "";
  const ownerToken = new URLSearchParams(window.location.search).get("owner") || "";
  const [playbill, setPlaybill] = useState<PublicPlaybill | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setStatus("missing");
      return;
    }
    setStatus("loading");
    fetchPlaybill(token, ownerToken || undefined)
      .then((value) => {
        if (cancelled) return;
        if (!value) {
          setStatus("missing");
          return;
        }
        setPlaybill(value);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [token, ownerToken]);

  async function copyLink() {
    try {
      const publicUrl = `${window.location.origin}/p/${encodeURIComponent(token)}`;
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function removePlaybill() {
    if (!ownerToken) return;
    if (!window.confirm("Delete this playbill and its notes? This cannot be undone.")) return;
    const ok = await deletePlaybill(token, ownerToken);
    if (ok) navigate("/");
  }

  if (status === "loading") {
    return (
      <div className="stage-page">
        <main className="playbill playbill--narrow">
          <Masthead compact rightLabel="Playbill" />
          <section className="simple-page" aria-busy="true">
            <p className="eyebrow">Binding the playbill…</p>
            <div className="skeleton skeleton--line" />
            <div className="skeleton skeleton--button" />
          </section>
          <Footer repoUrl="https://github.com/PhiBao/the-callback" />
        </main>
      </div>
    );
  }

  if (status === "missing" || !playbill) {
    return (
      <div className="stage-page">
        <main className="playbill playbill--narrow">
          <Masthead compact rightLabel="Playbill" />
          <section className="simple-page">
            <p className="eyebrow">Not on the board</p>
            <h1 className="section-title">This playbill is not in the program.</h1>
            <p className="hero__lead">
              The link may be wrong, or the playbill may have been deleted. Call the stage door to
              start a new one.
            </p>
            <button className="button button--primary" type="button" onClick={() => navigate("/")}>
              Back to the stage door
            </button>
          </section>
          <Footer repoUrl="https://github.com/PhiBao/the-callback" />
        </main>
      </div>
    );
  }

  const opening = playbill.openingNight;
  const openingLabel =
    opening.status === "done"
      ? "Opening night · done"
      : opening.status === "called"
        ? "Opening night · called"
        : opening.status === "scheduled"
          ? "Opening night · scheduled"
          : opening.status === "failed"
            ? "Opening night · failed"
            : "In previews";

  return (
    <div className="stage-page">
      <main className="playbill playbill--narrow">
        <Masthead compact rightLabel="Playbill" />

        <header className="playbill-head">
          <p className="eyebrow">The Callback presents</p>
          <h1 className="playbill-head__title">{playbill.play.title}</h1>
          <p className="playbill-head__byline">
            A one-man play by {playbill.play.actor}
            <br />
            Starring {playbill.play.actor} as Elias Ward
          </p>
          <div className="playbill-head__meta">
            <div>
              <p className="eyebrow">Outside ear</p>
              <p className="playbill-head__name">{playbill.outsideEar}</p>
            </div>
            <div className="playbill-head__stamp">{openingLabel}</div>
          </div>
        </header>

        <NoteLedger notes={playbill.notes} />

        <section className="opening-card" aria-labelledby="opening-title">
          <div>
            <p className="eyebrow">Opening night</p>
            <h2 id="opening-title" className="section-title section-title--small">
              {opening.status === "done"
                ? "The house lights are up."
                : opening.status === "scheduled"
                  ? "Julian has your time."
                  : opening.status === "called"
                    ? "The call is on its way."
                    : opening.status === "failed"
                      ? "The callback didn't connect."
                      : "No callback booked yet."}
            </h2>
            <p className="opening-card__line">
              {opening.status === "scheduled" && opening.scheduledFor
                ? `Scheduled for ${formatDate(opening.scheduledFor)}.`
                : opening.status === "done"
                  ? "He performed the final scene with your notes. The playbill is yours."
                  : opening.status === "failed"
                    ? "The call was not answered. Call the stage door to try again; nothing was marked as done."
                    : "Call the stage door, give Julian a note, and ask him to ring you for opening night."}
            </p>
          </div>
          <div className="opening-card__actions">
            <button className="button button--ghost button--small" type="button" onClick={copyLink}>
              {copied ? "Link copied" : "Copy playbill link"}
            </button>
            <button className="button button--ghost button--small" type="button" onClick={() => window.print()}>
              Print
            </button>
            {playbill.ownerView ? (
              <button className="button button--ghost button--small button--danger" type="button" onClick={removePlaybill}>
                Delete playbill
              </button>
            ) : null}
          </div>
        </section>

        {playbill.transcripts.length ? (
          <section className="transcript-excerpts" aria-labelledby="excerpts-title">
            <p className="eyebrow">From the rehearsal log</p>
            <h2 id="excerpts-title" className="section-title section-title--small">
              Before / after, on the line
            </h2>
            <div className="transcript-excerpts__list">
              {playbill.transcripts.map((transcript) => (
                <article key={transcript.callId} className="transcript-excerpt">
                  <p className="eyebrow">
                    {transcript.mode === "opening" ? "Opening night" : "Rehearsal"} · call{" "}
                    {transcript.callId.slice(0, 8)}
                  </p>
                  {transcript.lines.map((line, index) => (
                    <p className="transcript-excerpt__line" key={`${transcript.callId}-${index}`}>
                      <span className="transcript-excerpt__role">{line.role}</span> {line.text}
                    </p>
                  ))}
                </article>
              ))}
            </div>
          </section>
        ) : null}

        <p className="playbill__privacy">
          This playbill hides your phone number. Notes are stored so Julian can remember them; we do
          not store call recordings. Julian is a fictional AI character.
        </p>

        <Footer repoUrl="https://github.com/PhiBao/the-callback" />
      </main>
    </div>
  );
}
