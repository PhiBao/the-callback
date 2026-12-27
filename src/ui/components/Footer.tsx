import { Link } from "../router";
import { Mark } from "./Masthead";

export function Footer({ repoUrl }: { repoUrl?: string }) {
  return (
    <footer className="site-footer">
      <div className="site-footer__brand">
        <Mark className="site-footer__mark" />
        <div>
          <p className="site-footer__name">The Callback</p>
          <p className="site-footer__line">
            An interactive audio play. Julian is a fictional AI character.
          </p>
        </div>
      </div>
      <nav className="site-footer__links" aria-label="Footer">
        <Link href="/proof">Proof</Link>
        <Link href="/call">Call in browser</Link>
        {repoUrl ? (
          <a href={repoUrl} rel="noreferrer">
            Source
          </a>
        ) : null}
        <span>Built with Twilio Conversation Relay</span>
      </nav>
    </footer>
  );
}
