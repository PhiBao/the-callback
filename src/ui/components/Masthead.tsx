import { Link } from "../router";

export function Mark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      role="img"
      aria-label="The Callback ticket mark"
    >
      <rect x="4" y="9" width="56" height="46" rx="3" fill="var(--burgundy)" />
      <circle cx="11" cy="32" r="4.2" fill="var(--stage)" />
      <circle cx="53" cy="32" r="4.2" fill="var(--stage)" />
      <path
        d="M41.5 23.5c-2.6-3.2-6.2-4.8-10.3-4.8-7.7 0-13.6 5.6-13.6 13.3S23.5 45.3 31.2 45.3c4.2 0 7.9-1.7 10.5-5"
        fill="none"
        stroke="var(--paper)"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <circle cx="48.5" cy="43.5" r="3.4" fill="var(--amber)" />
    </svg>
  );
}

export function Masthead({
  compact = false,
  rightLabel = "Issue 01 · Previews",
}: {
  compact?: boolean;
  rightLabel?: string;
}) {
  return (
    <header className={`masthead${compact ? " masthead--compact" : ""}`}>
      <div className="masthead__top">
        <Link className="masthead__brand" href="/" aria-label="The Callback home">
          <Mark className="masthead__mark" />
          <span className="masthead__wordmark">The Callback</span>
        </Link>
        <span className="masthead__issue">{rightLabel}</span>
      </div>
      <div className="masthead__rule" aria-hidden="true" />
    </header>
  );
}
