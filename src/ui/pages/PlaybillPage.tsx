import { Footer } from "../components/Footer";
import { Masthead } from "../components/Masthead";

export function PlaybillPage() {
  return (
    <div className="stage-page">
      <main className="playbill playbill--narrow">
        <Masthead compact rightLabel="Playbill" />
        <section className="simple-page">
          <p className="eyebrow">Playbill</p>
          <h1 className="section-title">Your notes are being bound.</h1>
          <p className="hero__lead">
            The playbill page will show the notes you gave Julian and the exact lines they changed.
          </p>
        </section>
        <Footer />
      </main>
    </div>
  );
}
