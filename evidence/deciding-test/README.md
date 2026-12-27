# Deciding test — baseline vs treatment

**Date:** 2026-12-27 (UTC)  
**Build:** local Worker + D1 + Durable Object + Workers AI REST fallback + real Twilio Conversation Relay protocol messages  
**Method:** Scripted Twilio Conversation Relay WebSocket protocol (`setup`, `prompt`) against the local Worker. The same `CallSession` Durable Object, D1 note ledger, performance engine, and Julian conversation engine used by the live phone path. Caller identities were synthetic `client:` IDs so no SMS or real phone number was used. The real Twilio transport was verified separately in T02 (real Conversation Relay setup/prompt) and T07 (real outbound callback into opening mode).

## Pre-registered pass conditions
- Treatment applies the exact stored audio tag + target line in **3/3** cases.
- Baseline (fresh caller key / memoryless) applies it in **0/3** cases.
- Opening-night callback connects and performs stored tags in **1/1** real callback (T07).
- At least **2/3** first-time callers give a clear note without coaching. **Not run in this session** — requires consenting humans. Do not count this as passed.

## Results

| Case | Caller note | Julian reply | Treatment: tag + target applied? | Baseline: tag applied? |
|---|---|---|---|---|
| 1 | “Play the refrain softer.” | “Softer on the refrain. I'll try it.” | **Yes** — `[softly] A watch doesn't keep time. It keeps what you're waiting for.` | **No** |
| 2 | “Make the refrain slower.” | “I'll try it slower. Call me back.” | **Yes** — `[slowly] A watch doesn't keep time. It keeps what you're waiting for.` | **No** |
| 3 | “Pause before the final line.” | “Yes, a pause before the final line.” | **Yes** — `[slowly] ... I'm done waiting.` | **No** |

**Technical result:** Treatment **3/3**, baseline **0/3**. Opening-night outbound callback in T07 entered `mode: opening`, `sceneNumber: 3` and finalized after performing Scene 3. The opening-night test used the Twilio number as a self-call loop, so the audio could not be judged by a human; the protocol logs show the opening sequence ran.

**Wave 3 recheck (case 3 pause boundary):** Pause is now defined as a beat before the target line starts, not a pause inside the line. Re-run on 2026-12-27 UTC: note reply included `[slowly] ... I'm done waiting.`; returning call included that tagged line at the start of the performance; baseline fresh caller did not include it. The audible silence itself still needs an independent listener test.

**First-time caller result:** **Unknown / not run.** No human callers were available in this session. The build must not claim observed human retention or “people want to call back” from this test. This is the main remaining validation gap.

## Negative case
- The conversation engine drops invalid notes and returns a deterministic fallback reply; no note row is written. Tested in `test/conversation.test.ts`.
- Interruption trims the last assistant line to `utteranceUntilInterrupt` and removes that line's pending note application; tested in `test/transcript.test.ts` and implemented in `CallSession.onInterrupt`.

## Limits
- Scripted protocol calls do not prove PSTN audio quality, latency, or human turn-taking. Those require a live human call.
- The Workers AI binding was unavailable in local Wrangler; the test used the Workers AI REST endpoint with the same model (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`). Production uses the binding.
- No audio recordings are stored. The evidence is transcript/protocol output, not a recording.

## Raw result JSON
See `results.json` and `calls.csv` in this directory.
