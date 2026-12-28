# Production deploy check

**Date:** 2026-12-27 UTC  
**Worker:** https://the-callback.kiter0211.workers.dev  
**Code commit / BUILD_ID:** `63b67fc` (`/health` returns `commit: "9b12a0a"`)  
**Wave 3 deploy version ID:** `76683417-1b20-4d09-bfe1-1222a938e49c`  
**D1 database:** `the-callback-db` (`be92796c-925d-4cef-8335-51c7fe16cf19`), migrations `0001_init.sql` and `0002_owner_tokens_consent.sql` applied remotely.  
**Twilio number Voice webhook:** `https://the-callback.kiter0211.workers.dev/twilio/voice`  
**TwiML App Voice URL:** `https://the-callback.kiter0211.workers.dev/twilio/voice`

## Checks
- `GET /health` → `200 {"ok":true,"commit":"9b12a0a",...}`.
- `GET /api/config` → returns public phone number, play metadata, callback-code-required flag, max call minutes.
- `GET /api/proof` → returns evidence JSON (12 test files / 53 tests).
- Production Conversation Relay protocol check: signed webhook → `POST /twilio/voice 200`; `wss://.../ws` upgrade; `relay_setup`; greeting; scene performance; note “Pause before the final line.” → immediate `[slowly] ... I'm done waiting.`; second call includes the tagged reprise.
- Browser call via headless Chromium + fake microphone on `/call`: status `ON THE LINE · 0:04`; Worker logs show `POST /twilio/voice 200`, `GET /ws 101`, `relay_setup`, finalize.
- Production callback API: `201` with `{callbackId, scheduledFor}` only (no playbill URL); public playbill `ownerView:false`, owner view `ownerView:true`; delete without owner token `403`.
- Twilio number and TwiML App both point at the production `/twilio/voice` URL.

## Limits / not verified in production yet
- A human answering the phone call and speaking naturally was not available in this session; fake microphone only proves signaling/transport/call lifecycle.
- Human-answered opening-night callback and real-phone SMS receipt are not yet verified; confirm in T23/Gate 3 access check.
- First-time human caller and independent listener tests are not run.
- No real user traction is claimed.
