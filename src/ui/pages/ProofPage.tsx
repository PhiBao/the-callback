import { Footer } from "../components/Footer";
import { Masthead } from "../components/Masthead";

export function ProofPage() {
  return (
    <div className="stage-page">
      <main className="playbill playbill--narrow">
        <Masthead compact rightLabel="Proof" />
        <section className="simple-page">
          <p className="eyebrow">Proof</p>
          <h1 className="section-title">The note is in the performance.</h1>
          <p className="hero__lead">
            The proof page will show the baseline vs treatment test, latency, limits, and what is
            real.
          </p>
        </section>
        <Footer />
      </main>
    </div>
  );
}
