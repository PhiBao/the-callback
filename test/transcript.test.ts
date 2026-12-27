import { describe, expect, it } from "vitest";
import {
  appendTranscript,
  parseTranscript,
  serializeTranscript,
  trimLastAssistantToHeard,
  type TranscriptEntry,
} from "../src/call/transcript";

describe("transcript helpers", () => {
  it("appends and round-trips entries", () => {
    const entries: TranscriptEntry[] = [];
    appendTranscript(entries, { role: "caller", text: "hello", at: 1 });
    appendTranscript(entries, { role: "julian", text: "one note", at: 2 });
    const parsed = parseTranscript(serializeTranscript(entries));
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ role: "caller", text: "hello", at: 1 });
  });

  it("trims the last assistant line to what was heard on interrupt", () => {
    const entries: TranscriptEntry[] = [
      { role: "caller", text: "go", at: 1 },
      { role: "elias", text: "A watch doesn't keep time. It keeps what you're waiting for.", at: 2 },
    ];
    trimLastAssistantToHeard(entries, "A watch doesn't keep time.");
    expect(entries[1].text).toBe("A watch doesn't keep time.");
  });

  it("clears the last assistant line when nothing was heard", () => {
    const entries: TranscriptEntry[] = [
      { role: "julian", text: "That's the scene.", at: 1 },
    ];
    trimLastAssistantToHeard(entries, undefined);
    expect(entries[0].text).toBe("");
  });

  it("handles malformed transcript JSON", () => {
    expect(parseTranscript("not json")).toEqual([]);
    expect(parseTranscript(null)).toEqual([]);
    expect(parseTranscript('{"role":"caller"}')).toEqual([]);
  });
});
