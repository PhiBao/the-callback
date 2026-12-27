import { Footer } from "../components/Footer";
import { Masthead } from "../components/Masthead";

export function CallPage() {
  return (
    <div className="stage-page">
      <main className="playbill playbill--narrow">
        <Masthead compact rightLabel="Stage door · Browser call" />
        <section className="simple-page">
          <p className="eyebrow">Stage door</p>
          <h1 className="section-title">Call Julian from your browser.</h1>
          <p className="hero__lead">
            The browser call panel is being wired to the stage door. Use the phone number on the
            playbill if you want to call now.
          </p>
        </section>
        <Footer />
      </main>
    </div>
  );
}
