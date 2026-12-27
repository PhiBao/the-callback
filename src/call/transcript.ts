export type TranscriptRole = "caller" | "julian" | "elias" | "system";

export interface TranscriptEntry {
  role: TranscriptRole;
  text: string;
  at: number;
  sceneId?: string;
  lineId?: string;
  targetLineId?: string;
  noteId?: string;
  audioTag?: string;
  fallback?: boolean;
}

export function parseTranscript(json: string | null | undefined): TranscriptEntry[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is TranscriptEntry =>
        Boolean(entry) &&
        typeof entry === "object" &&
        typeof (entry as TranscriptEntry).role === "string" &&
        typeof (entry as TranscriptEntry).text === "string",
    );
  } catch {
    return [];
  }
}

export function serializeTranscript(entries: TranscriptEntry[]): string {
  return JSON.stringify(entries);
}

export function appendTranscript(
  entries: TranscriptEntry[],
  entry: Omit<TranscriptEntry, "at"> & { at?: number },
): TranscriptEntry[] {
  entries.push({ ...entry, at: entry.at ?? Date.now() });
  return entries;
}

export function lastAssistantEntry(entries: TranscriptEntry[]): TranscriptEntry | undefined {
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (entry.role === "julian" || entry.role === "elias") return entry;
  }
  return undefined;
}

export function trimLastAssistantToHeard(
  entries: TranscriptEntry[],
  utteranceUntilInterrupt: string | undefined,
): void {
  const last = lastAssistantEntry(entries);
  if (!last) return;
  if (!utteranceUntilInterrupt) {
    last.text = "";
    return;
  }
  last.text = utteranceUntilInterrupt;
}
