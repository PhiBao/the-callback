import { useEffect, useState } from "react";
import { fetchConfig, type PublicConfig } from "../api";
import { Link } from "../router";
import { CallbackForm } from "../components/CallbackForm";
import { Footer } from "../components/Footer";
import { Masthead } from "../components/Masthead";
import { PhoneActions, PhoneCard } from "../components/PhoneCard";

const STEPS = [
  {
    number: "01",
    title: "He performs a scene.",
    body: "Julian steps into the play. You hear Elias, a watchmaker closing his father's shop on its last night.",
  },
  {
    number: "02",
    title: "You give one note.",
    body: "Softer. Slower. Angrier. Warmer. More tired. Or where to pause. One direction, in your own words.",
  },
  {
    number: "03",
    title: "He remembers it.",
    body: "Call back and he applies your note to the line. Then he rings you for opening night.",
  },
];

export function StageDoorPage() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [error, setError] = useState(false);
  const [showMobileBar, setShowMobileBar] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchConfig()
      .then((value) => {
        if (!cancelled) setConfig(value);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setShowMobileBar(window.scrollY > 560);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const phoneNumber = config?.phoneNumber ?? "";
  const play = config?.play ?? {
    title: "The Second Hand",
    actor: "Julian Marsh",
    playwright: "Julian Marsh",
    character: "Elias Ward",
  };

  return (
    <div className="stage-page">
      <a className="skip-link" href="#main">
        Skip to the playbill
      </a>

      <main id="main" className="playbill">
        <Masthead />

        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__copy">
            <p className="eyebrow">A one-man show by telephone</p>
            <h1 id="hero-title" className="hero__title">
              A one-man show that gets better every time you call.
            </h1>
            <p className="hero__lead">
              Julian Marsh is rehearsing <em>The Second Hand</em>. He needs an outside ear. Call the
              stage door, give him one note, and he&apos;ll remember it on opening night.
            </p>
            {error ? (
              <div className="notice notice--error" role="alert">
                <p>
                  The stage door line is having trouble loading. Check your connection and try
                  again in a moment.
                </p>
                <button className="button button--primary" type="button" onClick={() => window.location.reload()}>
                  Try again
                </button>
              </div>
            ) : config ? (
              <PhoneActions
                phoneNumber={phoneNumber}
                onCallbackClick={() =>
                  document.getElementById("callback")?.scrollIntoView({ behavior: "smooth" })
                }
              />
            ) : (
              <div className="phone-actions phone-actions--loading" aria-busy="true">
                <p className="eyebrow">Opening the stage door…</p>
                <div className="skeleton skeleton--line" />
                <div className="skeleton skeleton--button" />
              </div>
            )}
          </div>

          <PhoneCard
            phoneNumber={phoneNumber}
            playTitle={play.title}
            actor={play.actor}
            character={play.character}
          />
        </section>

        <section className="steps" aria-label="How a call works">
          {STEPS.map((step) => (
            <article className="step" key={step.number}>
              <p className="step__number">{step.number}</p>
              <h2 className="step__title">{step.title}</h2>
              <p className="step__body">{step.body}</p>
            </article>
          ))}
        </section>

        <section className="proof-strip" aria-label="Evidence">
          <div>
            <p className="eyebrow eyebrow--amber">A real call, not a demo</p>
            <p className="proof-strip__line">
              Every note is stored, every application is checked, and the opening-night callback is
              a real outbound phone call.
            </p>
          </div>
          <div className="proof-strip__links">
            <Link href="/proof#deciding-test">See the before / after test</Link>
            <Link href="/proof">Read the proof and limits</Link>
          </div>
        </section>

        <CallbackForm />

        <section className="play-section" aria-labelledby="play-title">
          <div className="play-section__text">
            <p className="eyebrow">The play</p>
            <h2 id="play-title" className="section-title">
              The Second Hand
            </h2>
            <p>
              Ward &amp; Son is a watch repair shop on its last night. Elias Ward has one watch left
              on the bench, one customer he can&apos;t explain, and one question he has been avoiding
              since his father died.
            </p>
            <p>
              It is a small play about the things we keep wound so we don&apos;t have to let them
              stop. Julian performs it as a one-man show. He is still not sure the last scene lands.
            </p>
            <div className="billing-block">
              <p>
                <span>The Second Hand</span>
                <br />
                A one-man play by {play.playwright}
                <br />
                Starring {play.actor} as {play.character}
              </p>
            </div>
          </div>
          <blockquote className="refrain">
            <p className="eyebrow eyebrow--burgundy">From the refrain</p>
            <p className="refrain__line">
              &ldquo;A watch doesn&apos;t keep time. It keeps what you&apos;re waiting for.&rdquo;
            </p>
            <footer className="refrain__foot">Elias Ward, Scene One</footer>
          </blockquote>
        </section>

        <section className="practical" aria-labelledby="practical-title">
          <p className="eyebrow">Before you call</p>
          <h2 id="practical-title" className="section-title section-title--small">
            A few practical notes
          </h2>
          <div className="practical__grid">
            <article>
              <h3>He is fictional</h3>
              <p>
                Julian is a fictional AI character in an interactive play. He is not a real person
                and will never claim to be one.
              </p>
            </article>
            <article>
              <h3>What we remember</h3>
              <p>
                Your first name, your notes, and when you want opening night. We do not store call
                recordings. Your playbill hides your phone number.
              </p>
            </article>
            <article>
              <h3>What to say</h3>
              <p>
                Call, say yes, listen to the scene, then give one direction: softer, slower,
                angrier, warmer, more tired, or where to pause.
              </p>
            </article>
          </div>
        </section>

        <Footer />
      </main>

      {config ? (
        <div
          className={`mobile-call-bar${showMobileBar ? " mobile-call-bar--visible" : ""}`}
          aria-label="Call the stage door"
          aria-hidden={!showMobileBar}
        >
          <div>
            <p className="mobile-call-bar__label">Stage door</p>
            <a className="mobile-call-bar__number" href={`tel:${config.phoneNumber.replace(/[^\d+]/g, "")}`}>
              {config.phoneNumber}
            </a>
          </div>
          <div className="mobile-call-bar__actions">
            <Link className="button button--ghost button--small" href="/call">
              Browser
            </Link>
            <a
              className="button button--primary button--small"
              href={`tel:${config.phoneNumber.replace(/[^\d+]/g, "")}`}
            >
              Call
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
