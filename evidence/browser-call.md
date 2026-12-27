# Browser call check

**Date:** 2026-12-27 UTC  
**Build:** local Worker at `http://localhost:8787` behind the Cloudflare tunnel; TwiML App Voice URL points to `https://<tunnel>/twilio/voice`.

**Method:** Headless Chromium with fake microphone/media flags (`--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`) opened `/call`, clicked **Start call**, waited 8 seconds, read the UI status and Worker logs.

**Observed:**
- UI status: `ON THE LINE · 0:04` with `LIVE` orb and Mute/End call controls.
- Worker log: `POST /twilio/voice 200`, `GET /ws 101 Switching Protocols`, `relay_setup` with `mode: rehearsal`, `sceneNumber: 1`, `connectionType: initial`, then `call_finalized` after the browser closed.
- No console errors.

**Limit:** The fake microphone sends synthetic audio, not human speech; this verifies the Twilio Voice JS SDK token, TwiML App, webhook, Conversation Relay WebSocket, and call lifecycle, not human conversation quality. Human speech/turn-taking still needs a live human call.
