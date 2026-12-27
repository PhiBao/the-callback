# The Callback

**A fictional actor preparing for opening night remembers every note you give him and performs the finished scene for you.**

A phone-first interactive play built for the Twilio Voice AI Hackathon (Track 2: The Voice-First NPC).

> Full submission README, provenance, evidence, and limitations will be finalized in Wave 3 after the Gate 2.5 product review.

## Live

- **App:** https://the-callback.kiter0211.workers.dev
- **Stage door:** +1 804 315 1987
- **Browser call:** https://the-callback.kiter0211.workers.dev/call
- **Proof:** https://the-callback.kiter0211.workers.dev/proof
- **Health:** https://the-callback.kiter0211.workers.dev/health

The callback demo code is provided only in the Devpost submission testing instructions.

## Local setup

```bash
pnpm install
cp .env.example .env
# fill in Twilio + app values locally; never commit .env
pnpm typecheck
pnpm test
pnpm build
pnpm exec wrangler dev
```

For local Twilio webhooks, run a tunnel (`cloudflared tunnel --url http://localhost:8787`), set `PUBLIC_BASE_URL`/`APP_ORIGIN` to the tunnel URL, and point the Twilio number/TwiML App at `https://<tunnel>/twilio/voice`.

## Twilio check

```bash
pnpm twilio:check
```

Prints only non-secret status (account type, balance, number count/capabilities).

## Production deploy

```bash
pnpm build
pnpm exec wrangler d1 migrations apply DB --remote
pnpm exec wrangler deploy
```

Production secrets (set with `wrangler secret put`, never committed): `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY_SID`, `TWILIO_API_KEY_SECRET`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, `TWILIO_TWIML_APP_SID`, `CALLBACK_DEMO_CODE`, `CALLER_HMAC_SECRET`.

Production vars live in `wrangler.jsonc` (`PUBLIC_BASE_URL`, `APP_ORIGIN`, limits, `ENVIRONMENT`). The Twilio number's Voice webhook and the TwiML App Voice URL must both point to `https://the-callback.kiter0211.workers.dev/twilio/voice`.

## Architecture

- Cloudflare Worker serving the React/Vite frontend + HTTP API + Twilio webhooks.
- Durable Object `CallSession` per call for Conversation Relay WebSocket + call state.
- D1 for callers, calls, notes, playbills, callbacks, rate buckets, events.
- Workers AI `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (JSON mode) for Julian's conversation only.
- Twilio Conversation Relay (ElevenLabs v4 TTS, Deepgram nova-3 STT), Twilio Voice REST API for outbound callbacks, Twilio Voice JS SDK for browser calls, Twilio Messaging for playbill SMS.
