# Wave 3 release recheck

**Date:** 2026-12-27 UTC  
**Code commit / BUILD_ID:** `9b12a0a` (Wave 3 fixes + public source link); deployed Worker version `af5d3746-c1e7-4bca-8c10-7d789a6a210c`; `/health` commit `9b12a0a`.  
**Local main:** `5dc96b3` (deploy config commit after `9b12a0a`).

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
