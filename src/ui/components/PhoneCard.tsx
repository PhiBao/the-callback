import { useState } from "react";
import { Link } from "../router";
import { telHref } from "../api";

export function PhoneCard({
  phoneNumber,
  playTitle,
  actor,
  character,
}: {
  phoneNumber: string;
  playTitle: string;
  actor: string;
  character: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(phoneNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <aside className="call-sheet" aria-label="Tonight's call sheet">
      <div className="call-sheet__stamp" aria-hidden="true">
        Previews
      </div>
      <p className="eyebrow">Tonight&apos;s call sheet</p>
      <h2 className="call-sheet__title">{playTitle}</h2>
      <p className="call-sheet__byline">
        A one-man play by {actor}
        <br />
        Starring {actor} as {character}
      </p>
      <div className="call-sheet__rule" aria-hidden="true" />
      <dl className="call-sheet__cast">
        <div>
          <dt>Outside ear</dt>
          <dd>You</dd>
        </div>
        <div>
          <dt>Scenes</dt>
          <dd>Three</dd>
        </div>
        <div>
          <dt>Intermission</dt>
          <dd>None</dd>
        </div>
      </dl>
      <p className="call-sheet__note">
        One actor. One phone line. He performs a scene, you give one note, and he remembers it on
        opening night.
      </p>
    </aside>
  );
}

export function PhoneActions({
  phoneNumber,
  onCallbackClick,
}: {
  phoneNumber: string;
  onCallbackClick?: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(phoneNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="phone-actions">
      <div className="phone-actions__buttons">
        <a className="button button--primary" href={telHref(phoneNumber)}>
          Call the stage door
        </a>
        <Link className="button button--ghost" href="/call">
          Call in browser
        </Link>
      </div>
      <div className="phone-actions__number-row">
        <a className="phone-actions__number" href={telHref(phoneNumber)}>
          {phoneNumber}
        </a>
        <button className="text-button" type="button" onClick={copyNumber}>
          {copied ? "Copied" : "Copy number"}
        </button>
      </div>
      <p className="phone-actions__micro">
        No app. No account. Three to five minutes.{" "}
        {onCallbackClick ? (
          <button className="inline-link" type="button" onClick={onCallbackClick}>
            Or have Julian call you
          </button>
        ) : null}
      </p>
    </div>
  );
}
