# The Callback

**A fictional actor preparing for opening night remembers your notes and performs the finished scene for you.**

**Live app:** https://the-callback.kiter0211.workers.dev  
**Stage door:** +1 804 315 1987  
**Browser call:** https://the-callback.kiter0211.workers.dev/call  
**Proof:** https://the-callback.kiter0211.workers.dev/proof  
**Source:** https://github.com/PhiBao/the-callback  
**Track:** Twilio Voice AI Hackathon — Track 2: The Voice-First NPC. No partner prizes.

**Concrete result:** In a scripted before/after test, the note was applied in **3/3** treatment calls and **0/3** fresh-caller baseline calls (`evidence/deciding-test/`). The opening-night callback entered `mode: opening` and performed Scene 3 in the local self-call check. Human first-time callers and an independent listener test have **not** been run; see [Verification](#verification).

## Try it in 60 seconds

1. Open https://the-callback.kiter0211.workers.dev and call the stage door (or use **Call in browser**).
2. Say **yes** to Julian's invitation. He performs Scene 1 as Elias, the watchmaker.
3. Give one note: “Play the refrain softer” or “Don't rush the ending” or “Pause before the final line.”
4. Hang up and call back. Julian reprises the line with your note applied, then performs Scene 2.
5. Open https://the-callback.kiter0211.workers.dev/proof to inspect the baseline/treatment test and limits.
6. Optional: use **Have Julian call you** on the stage door page with the demo code from the submission testing instructions to schedule a real outbound opening-night call. The code is not stored in this repo.

The full flow takes about 3–5 minutes on a call. The browser path needs microphone permission; the phone path needs no account.

---

## Product

**What it is.** A phone-first interactive play. Julian Marsh is a fictional actor rehearsing an original one-man show, *The Second Hand*. The caller is his “outside ear”: Julian performs a scene, the caller gives one direction, and Julian remembers it for the next call and for opening night.

**Who it is for.** Theater lovers, audio-drama listeners, and anyone who wants a small participatory ritual with a character who remembers them.

**The problem.** Most audio and character experiences are passive or forgetful. A phone call is intimate and universal, but a generic AI character on a phone is still a chatbot with a voice. The Callback gives the caller a concrete job — direct a performance — and makes the result observable.

**Value proposition.** Give one note; hear it change a later performance; get a real opening-night callback; keep a playbill that records the note and the line it changed.

**Why now.** Real-time voice agents, cross-call memory, and outbound calling now make a persistent, directable character possible on an ordinary phone line. Twilio Conversation Relay handles speech recognition, text-to-speech, turn-taking, and barge-in; the app owns the play, the note ledger, and the memory.

**Key insight.** A character remembering your *name* is easy to fake; a character changing how he *acts a line* because of your note is specific, repeatable, and inspectable. All notes are kept in the playbill; for each target line, the latest accepted note governs the performance. The performance engine is deterministic; the model only handles Julian's conversation.

## User experience

1. **Stage door.** Call the number or open `/call`. Julian introduces himself and asks if he can do a piece.
2. **Performance.** On an explicit “yes,” Julian switches to Elias's voice and performs the scene. The caller can interrupt; interruption trims the transcript to what was actually heard.
3. **One note.** Julian asks for one direction: softer, slower, faster, angrier, warmer, more tired, or a beat before the line. The note is validated and stored with its target line and audio tag.
4. **Immediate reprise.** Julian performs the note-targeted line immediately with the tag applied, then asks the caller to call back for the whole scene.
5. **Return.** On the next call, Julian reprises the note and performs the next scene with stored notes applied.
6. **Opening night.** The caller can ask Julian to call them for opening night or use the web callback form. A real outbound Twilio call performs Scene 3 with the stored notes.
7. **Playbill.** `/p/<token>` shows the note ledger, before/after lines, and opening-night status. A separate owner link adds the caller's name and delete control; the public link is read-only.

## Innovation

- **Directable performance, not prompt-only memory.** Notes are structured data (`targetLineId`, `direction`, `audioTag`, raw text). The script engine applies them to the exact line; the model does not improvise the play.
- **Audible delivery direction.** ElevenLabs v4 audio tags (`[softly]`, `[slowly]`, `[angry]`, …) make the note affect delivery, not just wording. Pause is explicitly a beat **before** the target line.
- **Two voices.** Julian (en-US) steps out of the role; Elias (en-GB) performs the play. Conversation Relay switches voices with `<Language>` settings.
- **Real callback.** The opening-night call is a real Twilio Voice REST outbound call with a status callback, not a browser notification or simulation.
- **Honest proof surface.** `/proof` publishes the baseline/treatment test, the local latency numbers and their limits, the note-flow diagram, and what is unproven.

## Hackathon relevance

**Track 2: The Voice-First NPC.** The product is a fictional persona that reacts to the caller's speech, remembers past conversations, and gets better over time.

**Sponsor integration map (Twilio):**

| Twilio product | Job in the product | Code |
|---|---|---|
| Conversation Relay | Live call, STT (Deepgram), TTS (ElevenLabs v4), turn-taking, barge-in, reconnect, voice switching | `src/twilio/twiml.ts#L23-L59`, `src/call/session.ts`, `src/twilio/relay.ts` |
| Programmable Voice webhook + signature validation | Receives inbound/outbound calls, verifies `X-Twilio-Signature`, returns Conversation Relay TwiML | `src/worker.ts#L126-L203`, `src/twilio/signature.ts` |
| Voice REST API | Places the opening-night outbound call and receives delivery status | `src/twilio/outbound.ts#L12-L41`, `src/worker.ts#L55-L96`, `src/worker.ts#L239-L287` |
| Voice JS SDK | Browser call path with short-lived Access Token | `src/ui/components/CallPanel.tsx#L2-L98`, `src/twilio/voiceToken.ts#L20-L58`, `src/api/voiceToken.ts` |
| Programmable Messaging | Sends the playbill link after a completed call, only with SMS consent | `src/twilio/outbound.ts#L44-L71`, `src/call/session.ts` |
| Twilio status callback | Reconciles no-answer/busy/failed/completed callbacks | `src/worker.ts#L239-L287` |

No partner prizes exist for this event; no partner integration was added.

## Provenance

- **Built during the hackathon:** the repo was started on 2026-12-27 from an empty directory; all application code, play text, note engine, UI, tests, and evidence were written during the build. No prior project code or assets were reused.
- **AI tools:** built with coding agents using the planning/build package in `/home/kiter/common/discovery/twilio-voice-ai-2026/build/` (`BUILD.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `DESIGN.md`, `SCRIPT.md`, `TASKS.md`). The package was authored before the build; the build followed it with Wave 3 changes recorded in `PRODUCT_REVIEW.md`.
- **Original content:** *The Second Hand*, Julian Marsh, Elias Ward, and all script lines are original. No copyrighted music, lyrics, trademarks, or existing play text are used.
- **Open-source libraries:** React, Vite, TypeScript, Zod, Fontsource, `@twilio/voice-sdk`, Wrangler, Vitest, Cloudflare Workers/D1/Durable Objects/Workers AI, Twilio Conversation Relay/Programmable Voice/Messaging. See `package.json` and `pnpm-lock.yaml`.
- **License:** MIT (`LICENSE`). The repository should be public with the MIT license visible in the GitHub About section.

## Architecture

- **Frontend:** React 19 + Vite 8 + TypeScript, static assets served by the Cloudflare Worker. Pages: `/` Stage Door, `/call` browser call, `/p/:token` playbill, `/proof`.
- **Backend:** Cloudflare Worker (`src/worker.ts`) with a `CallSession` Durable Object per call for the Conversation Relay WebSocket and call state, D1 for callers/calls/notes/playbills/callbacks/rate buckets/events, and Workers AI for Julian's JSON-mode conversation.
- **Voice path:** Twilio Conversation Relay → Worker `/twilio/voice` (signed) → TwiML with two `<Language>` voices → WebSocket `/ws` → Durable Object → deterministic performance engine + Julian conversation engine → D1 note ledger.
- **Callback path:** `POST /api/callback` (origin-checked, demo-code-protected, consent + caps) or in-call request → D1 `callbacks` → Worker cron `* * * * *` → Twilio `Calls.json` → `/twilio/voice?mode=opening` → Scene 3 with stored notes; `/twilio/status` reconciles outcomes.
- **Memory/privacy:** caller key is HMAC-SHA256 of phone/browser identity; public playbill uses a random public token and hides the caller name; owner actions require a separate owner token; SMS requires durable consent; no call audio recordings are stored.

See `ARCHITECTURE.md` in the build package and `public/diagrams/note-flow.svg` for the note flow.

## Running

**Prerequisites:** Node 24, pnpm 11, a Twilio account with Conversation Relay enabled and a voice/SMS number, a Cloudflare account with Workers/D1/Durable Objects/Workers AI.

```bash
pnpm install
cp .env.example .env
# fill in local values; never commit .env
pnpm typecheck
pnpm test
pnpm build
pnpm exec wrangler dev --port 8787 --local
```

For local Twilio webhooks, expose the Worker with `cloudflared tunnel --url http://localhost:8787`, set `PUBLIC_BASE_URL`/`APP_ORIGIN` to the tunnel URL, and point the Twilio number and TwiML App at `https://<tunnel>/twilio/voice`.

**Environment variable names** (see `.env.example`; values never committed): `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_TWIML_APP_SID`, `PUBLIC_BASE_URL`, `APP_ORIGIN`, `CALLBACK_DEMO_CODE`, `CALLER_HMAC_SECRET`, `MAX_CALLS_PER_DAY`, `MAX_CALLBACKS_PER_DAY`, `MAX_CALLS_PER_CALLER_PER_DAY`, `MAX_CALLBACKS_PER_PHONE_PER_DAY`, `MAX_CALLBACK_REQUESTS_PER_IP_PER_DAY`, `MAX_CALL_MINUTES`, `ENVIRONMENT`, `BUILD_ID`. Optional local-dev fallback: `CF_AI_API_TOKEN`, `CF_ACCOUNT_ID`.

**Production deploy:**

```bash
pnpm build
pnpm exec wrangler d1 migrations apply DB --remote
pnpm exec wrangler deploy
```

Set production secrets with `wrangler secret put` (never commit them). The Twilio number Voice webhook and TwiML App Voice URL must point to `https://the-callback.kiter0211.workers.dev/twilio/voice`.

## Demo

1. Open https://the-callback.kiter0211.workers.dev.
2. Call +1 804 315 1987, or click **Call in browser** and allow microphone access.
3. Say yes, listen to Scene 1, give one note, hang up, call back, hear the reprise and Scene 2.
4. Open `/proof` for the deciding test and limits.
5. For opening night, use **Have Julian call you** with the demo code from the submission testing instructions and a consenting phone number. The call is a real outbound Twilio call.

## Verification

**Implemented / real / live:**
- Twilio Conversation Relay inbound calls with ElevenLabs v4 voices and Deepgram transcription.
- Twilio Voice REST outbound opening-night callback and status callback.
- Twilio Voice JS SDK browser call with short-lived Access Token.
- Twilio Messaging playbill SMS, gated by in-call consent.
- D1 note ledger, owner/public playbill tokens, rate limits, HMAC caller keys.
- Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast` JSON-mode conversation with deterministic fallback.
- 12 test files / 53 tests (`pnpm test`), typecheck, build.

**Evidence:**
- `evidence/deciding-test/README.md` — baseline vs treatment 3/3 vs 0/3; first-time human caller test **not run**.
- `evidence/browser-call.md` — browser call with fake microphone; human speech quality not verified.
- `evidence/deploy-check.md` — production checks.
- `evidence/release-recheck/README.md` — Wave 3 recheck.
- `evidence/proof.json` — summary served at `/proof`.
- `evidence/ui-review/` — desktop/mobile screenshots and UI review notes.
- `evidence/video-demo.md` — local demo video details, QA result, and limits.

**Known limits / not proven:**
- No human first-time caller test (≥2/3 uncoached) yet.
- No independent listener test for audible note/pause effect; no human-answered opening-night call or real-phone SMS receipt yet.
- No call audio recordings are stored; transcripts/protocol logs are the evidence.
- Browser and phone identities are separate by design; a browser call does not inherit phone memory.
- Live mouth-to-ear latency has not been benchmarked; local protocol note-reply median 2,013 ms (n=4, Workers AI REST fallback) is not a PSTN measurement.
- A 124-second 1080p demo video was rendered locally with `open-video-demo`; the public YouTube upload is pending founder action. The event requires a public YouTube video under 3 minutes.
- No payments, ticketing, multi-character cast, user-generated plays, or social feed.

## Security and reliability

See `SECURITY.md` for the full threat model. Highlights:
- Twilio webhook/WebSocket signatures verified with HMAC-SHA1 using the Account Auth Token.
- Callback API requires same-origin, explicit consent, demo code, E.164 validation, and shared caps; returns a receipt only.
- Public playbill is read-only and hides the caller name; owner token is required for delete; deletion removes notes/callbacks/transcripts/playbill and clears caller PII.
- No arbitrary outbound dialing from caller speech; no secrets in logs; no recordings stored.
- Failure states: LLM timeout fallback, missing note, callback retry/status reconciliation, SMS failure, interruption trimming, max call duration, rate limits.

## Limitations and roadmap

- Human validation and listener testing are the next gate.
- Browser↔phone identity linking and verified handoff.
- More plays/characters only after the core directing loop is proven with real listeners.
- Optional custom domain, observability alerts, and a real capacity plan for judging.
