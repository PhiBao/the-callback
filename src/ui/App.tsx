export function App() {
  return (
    <main style={{ padding: "var(--space-8)", color: "var(--paper)" }}>
      <p
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: "var(--text-xs)",
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "var(--amber-soft)",
        }}
      >
        Stage door · opening soon
      </p>
      <h1
        style={{
          fontFamily: "var(--font-display)",
          fontSize: "var(--text-2xl)",
          lineHeight: 1,
          margin: "var(--space-4) 0",
        }}
      >
        The Callback
      </h1>
      <p style={{ maxWidth: "52ch", color: "var(--paper-2)" }}>
        A fictional actor preparing for opening night remembers every note you give him and performs
        the finished scene for you.
      </p>
    </main>
  );
}
