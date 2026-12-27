# Production deploy check

**Date:** 2026-12-27 UTC  
**Worker:** https://the-callback.kiter0211.workers.dev  
**Version ID:** `a3e1d6a9-d6d9-40f2-a2fa-fa1bd2f3cbc1` (redeployed after secrets/vars; current deployment)  
**D1 database:** `the-callback-db` (`be92796c-925d-4cef-8335-51c7fe16cf19`), migration `0001_init.sql` applied remotely.  
**Twilio number Voice webhook:** `https://the-callback.kiter0211.workers.dev/twilio/voice`  
**TwiML App Voice URL:** `https://the-callback.kiter0211.workers.dev/twilio/voice`

## Checks
- `GET /health` → `200 {"ok":true,...}`.
- `GET /api/config` → returns public phone number, play metadata, callback-code-required flag, max call minutes.
- `GET /api/proof` → returns evidence JSON.
- Production Conversation Relay protocol check: signed webhook → `POST /twilio/voice 200`; `wss://.../ws` upgrade; `relay_setup`; greeting; scene performance; note “Play the final line softer.” → Julian reply “Softer on the final line. I can do that.” (Workers AI binding works in production).
- Browser call via headless Chromium + fake microphone on `/call`: status `ON THE LINE · 0:04`; Worker logs show `POST /twilio/voice 200`, `GET /ws 101`, `relay_setup` with `mode: rehearsal`, `sceneNumber: 1`, `connectionType: initial`, then finalize.
- Twilio number and TwiML App both point at the production `/twilio/voice` URL.

## Limits / not verified in production yet
- A human answering the phone call and speaking naturally was not available in this session; fake microphone only proves signaling/transport/call lifecycle.
- Production outbound callback cron and SMS delivery were verified locally (self-call loop) but not yet with a human phone answering; confirm in T23/Gate 3 access check.
- No real user traction is claimed.
