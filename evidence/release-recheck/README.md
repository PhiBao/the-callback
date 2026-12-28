# Wave 3 release recheck

**Date:** 2026-12-27 UTC  
**Code commit / BUILD_ID:** `63b67fc` (Wave 3 fixes + public source link); deployed Worker version `76683417-1b20-4d09-bfe1-1222a938e49c`; `/health` commit `63b67fc`.  
**Local main:** `21fad8e` (deploy config commit after `63b67fc`).

## Rechecked
- `pnpm typecheck`, `pnpm test` — 12 files / 53 tests, passing.
- `pnpm build` — passing.
- Production Conversation Relay protocol: greeting; explicit “yes” starts Scene 1; “Pause before the final line.” → immediate `[slowly] ... I'm done waiting.`; second call includes the tagged reprise.
- Production browser call with fake microphone: `ON THE LINE · 0:04`; `POST /twilio/voice`, `GET /ws 101`, `relay_setup` mode rehearsal.
- Production callback API: returns receipt only (no playbill URL); public playbill `ownerView:false`, owner view `ownerView:true`; delete without owner token `403`.
- Production D1 migration `0002_owner_tokens_consent.sql` applied.

## Residual gaps
- Human first-time callers not run.
- Independent listener test for audible note/pause effect not run.
- Human-answered opening-night callback and real-phone SMS receipt not run.
- Live mouth-to-ear latency not benchmarked; capacity alerts not added.
- Browser and phone identities remain separate.
- Video not made (founder decision).
