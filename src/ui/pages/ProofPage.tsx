import { useEffect, useState } from "react";
import { Footer } from "../components/Footer";
import { Masthead } from "../components/Masthead";

interface ProofData {
  generatedAt: string;
  build: string;
  decidingTest: {
    cases: number;
    treatmentPassed: number;
    baselinePassed: number;
    openingNightCallback: { passed: number; total: number; mode: string };
    firstTimeCallers: { status: string; note: string };
    evidencePath: string;
  };
  latency: {
    status: string;
    note: string;
    noteReplyMs: number[];
    noteReplyMedianMs: number;
    noteReplyP95Ms: number;
    setupToFirstTextMedianMs: number;
    n: number;
  };
  tests: { files: number; passed: number; command: string };
  limits: string[];
}

export function ProofPage() {
  const [proof, setProof] = useState<ProofData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("/api/proof", { headers: { accept: "application/json" } })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<ProofData>;
      })
      .then(setProof)
      .catch(() => setError(true));
  }, []);

  return (
    <div className="stage-page">
      <main className="playbill playbill--narrow">
        <Masthead compact rightLabel="Proof" />
        <section className="proof-page">
          <p className="eyebrow">Proof · method · limits</p>
          <h1 className="section-title">The note is in the performance, not the prompt.</h1>
          <p className="hero__lead">
            We run the same call twice: once with memory, once without. The only difference should
            be whether Julian applies the note on the next call.
          </p>

          {error ? (
            <div className="notice notice--error" role="alert">
              <p>The proof summary could not load. The evidence is in the repository under evidence/.</p>
            </div>
          ) : null}

          {proof ? (
            <>
              <section className="proof-block" id="deciding-test" aria-labelledby="deciding-title">
                <p className="eyebrow">01 · Deciding test</p>
                <h2 id="deciding-title" className="section-title section-title--small">
                  Baseline vs treatment
                </h2>
                <div className="proof-table" role="table" aria-label="Deciding test results">
                  <div className="proof-table__row proof-table__row--head" role="row">
                    <span role="columnheader">Measure</span>
                    <span role="columnheader">Result</span>
                  </div>
                  <div className="proof-table__row" role="row">
                    <span role="cell">Cases (softer, slower, pause/final)</span>
                    <span role="cell">{proof.decidingTest.cases}</span>
                  </div>
                  <div className="proof-table__row" role="row">
                    <span role="cell">Treatment: tag + target applied</span>
                    <span role="cell">
                      <strong>
                        {proof.decidingTest.treatmentPassed}/{proof.decidingTest.cases}
                      </strong>
                    </span>
                  </div>
                  <div className="proof-table__row" role="row">
                    <span role="cell">Baseline: fresh caller key / no memory</span>
                    <span role="cell">
                      <strong>
                        {proof.decidingTest.baselinePassed}/{proof.decidingTest.cases}
                      </strong>
                    </span>
                  </div>
                  <div className="proof-table__row" role="row">
                    <span role="cell">Opening-night outbound callback</span>
                    <span role="cell">
                      <strong>
                        {proof.decidingTest.openingNightCallback.passed}/
                        {proof.decidingTest.openingNightCallback.total}
                      </strong>
                      <small>{proof.decidingTest.openingNightCallback.mode}</small>
                    </span>
                  </div>
                  <div className="proof-table__row" role="row">
                    <span role="cell">First-time human callers</span>
                    <span role="cell">
                      <strong>Unknown</strong>
                      <small>{proof.decidingTest.firstTimeCallers.note}</small>
                    </span>
                  </div>
                </div>
                <p className="proof-source">
                  Evidence: <code>{proof.decidingTest.evidencePath}</code> · generated{" "}
                  {new Date(proof.generatedAt).toUTCString()}
                </p>
              </section>

              <section className="proof-block" aria-labelledby="latency-title">
                <p className="eyebrow">02 · Latency</p>
                <h2 id="latency-title" className="section-title section-title--small">
                  What we measured, and where
                </h2>
                <div className="proof-stats">
                  <div>
                    <p className="proof-stat__value">{proof.latency.noteReplyMedianMs} ms</p>
                    <p className="proof-stat__label">median note reply · n={proof.latency.n}</p>
                  </div>
                  <div>
                    <p className="proof-stat__value">{proof.latency.noteReplyP95Ms} ms</p>
                    <p className="proof-stat__label">p95 note reply</p>
                  </div>
                  <div>
                    <p className="proof-stat__value">{proof.latency.setupToFirstTextMedianMs} ms</p>
                    <p className="proof-stat__label">setup → first local text</p>
                  </div>
                </div>
                <p className="proof-source">{proof.latency.note}</p>
              </section>

              <section className="proof-block" aria-labelledby="flow-title">
                <p className="eyebrow">03 · Where the note goes</p>
                <h2 id="flow-title" className="section-title section-title--small">
                  From caller speech to a later performance
                </h2>
                <figure className="proof-diagram">
                  <img
                    src="/diagrams/note-flow.svg"
                    alt="Diagram: caller gives one note; the server validates it; the note ledger stores raw text, direction, target line, and audio tag; the next performance or opening night applies the tag; Twilio Conversation Relay handles the voice layer."
                  />
                </figure>
              </section>

              <section className="proof-block" aria-labelledby="real-title">
                <p className="eyebrow">04 · What is real</p>
                <h2 id="real-title" className="section-title section-title--small">
                  Real, unproven, and not built
                </h2>
                <div className="proof-columns">
                  <div>
                    <h3>Real</h3>
                    <ul>
                      <li>Twilio Conversation Relay calls with barge-in and voice switching.</li>
                      <li>Twilio outbound opening-night callback via the Voice REST API.</li>
                      <li>Persistent D1 note ledger and deterministic audio-tag application.</li>
                      <li>Workers AI JSON-mode conversation with a deterministic fallback.</li>
                      <li>Twilio Voice JS SDK browser call with a short-lived Access Token.</li>
                      <li>{proof.tests.passed} automated checks across {proof.tests.files} files.</li>
                    </ul>
                  </div>
                  <div>
                    <h3>Not proven / not built</h3>
                    <ul>
                      {proof.limits.map((limit) => (
                        <li key={limit}>{limit}</li>
                      ))}
                      <li>No payments, ticketing, multi-character cast, or user-generated plays.</li>
                    </ul>
                  </div>
                </div>
              </section>
            </>
          ) : !error ? (
            <p className="eyebrow">Loading the proof…</p>
          ) : null}
        </section>
        <Footer repoUrl="https://github.com/PhiBao/the-callback" />
      </main>
    </div>
  );
}
