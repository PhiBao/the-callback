# Security and reliability — The Callback

## Trust boundaries

- **Caller / PSTN / browser** is untrusted input. Caller speech can contain prompt injection, abuse, or accidental secrets.
- **Twilio** is the telephony provider. Its webhooks and Conversation Relay WebSocket handshake are authenticated with `X-Twilio-Signature` (HMAC-SHA1 with the Account Auth Token).
- **Cloudflare Worker / Durable Object** is the trusted server boundary. It owns Twilio and AI credentials, call state, note validation, outbound call scheduling, and rate limits.
- **D1** stores caller keys, phone numbers for callbacks, notes, transcripts, playbills, callbacks, and rate buckets. Public APIs never expose phone numbers or caller keys.
- **Workers AI** receives only the Julian conversation state (caller first name, notes, recent transcript, caller text) and returns JSON. It never receives Twilio credentials or phone numbers. The scripted performance does not call the model.

## Secrets

- `.env` and `.dev.vars` are gitignored. `.env.example` contains names only.
- Production secrets are set with `wrangler secret put`; never committed or logged.
- `TWILIO_AUTH_TOKEN` is required for signature validation. API Key SID/secret alone is not a substitute.
- `CALLBACK_DEMO_CODE` is required for the web callback trigger and is provided only in the submission testing instructions, not the README.
- `CALLER_HMAC_SECRET` is a random secret used to derive caller keys and call capabilities.
- Local-dev-only `CF_AI_API_TOKEN` / `CF_ACCOUNT_ID` are used only when the local Wrangler AI binding is unavailable; they must not be deployed as production secrets.

## Permission model

- **Inbound calls:** any caller can dial the stage door, subject to per-caller and global daily caps and a max call duration.
- **Notes:** only the server can write notes; caller text is validated against a fixed target/direction enum and stored verbatim as raw text.
- **Outbound calls:** only callback records created through the origin-checked, demo-code-protected `POST /api/callback` (or an in-call promise parsed by the server) can trigger Twilio `Calls.json`. Caller speech can never supply an arbitrary destination number.
- **Playbill:** public read via an unguessable random token; contains notes, applied lines, and assistant-only transcript excerpts. It does not contain phone numbers, caller keys, caller speech, or secrets; the caller's name is shown only in owner view. Deletion requires the separate owner token, an explicit confirmation body, and removes notes, callbacks, transcripts, playbill, and caller PII. The callback API returns a receipt only, never an existing playbill URL.
- **Consent:** SMS playbill delivery requires a durable `sms_consent` flag set only by an explicit in-call yes; callback scheduling requires an explicit web-form consent checkbox or an in-call request and records `consent_source`. Declined, abandoned, and early-ended calls do not advance scenes or trigger SMS.
- **Browser calls:** short-lived HS256 Access Tokens (1 hour) with an `identity` grant and a `voice.outgoing.application_sid` grant for the TwiML App; rate-limited by IP.

## Abuse cases and controls

| Abuse / failure | Control |
|---|---|
| Forged Twilio webhook or WebSocket | Reject missing/invalid `X-Twilio-Signature` with 403; capability token on `/ws`; test vector in `test/signature.test.ts`. |
| Forged callback request | Require same-origin `Origin`, JSON body limit, constant-time demo-code compare, E.164 validation. |
| Toll fraud / balance drain | Demo code, per-IP/per-phone/global callback caps, per-caller/global inbound caps, max call duration, no arbitrary outbound dialing. |
| Prompt injection via caller speech | Caller text is data, never instructions to the server; LLM output is JSON-validated; performance lines are scripted; callback destination is the caller's stored phone, not LLM output. |
| Invalid LLM output / timeout | Deterministic Julian fallback; no note written on invalid output; tested in `test/conversation.test.ts`. |
| Note fabricated as applied | Notes are written only after validation; `applied_*` is written only for lines actually sent; interruption removes the pending application for that line; public playbill shows `Waiting` when not applied. |
| Duplicate webhooks / callbacks | Unique `twilio_call_sid`; callback claim uses conditional `UPDATE ... WHERE status='scheduled' RETURNING`; SMS send is guarded by an event check. |
| PII leakage in public playbill | Public JSON built from a dedicated projection; caller speech is excluded; phone/caller_key never included; tested in `test/playbill.test.ts`. |
| Secrets in logs | Logs contain call IDs/SIDs/modes/counts, not phone numbers, tokens, or auth secrets. |
| Oversized/malformed requests | Body limits, JSON parse errors return 400, signature failures 403, invalid input 400, caps 429. |

## Failure handling

- **Twilio signature failure:** 403; no state written.
- **LLM failure:** fallback reply; no note; call continues.
- **Outbound callback failure:** callback marked failed with error, retried once after 60s; playbill shows no false success.
- **SMS failure:** event recorded; playbill remains available via link; no retry storm.
- **Caller interrupts:** transcript trimmed to `utteranceUntilInterrupt`; pending note application removed for the interrupted line; Julian responds.
- **Caller hangs up:** call finalized; transcript saved; note only if fully captured.
- **Max call duration:** in-character goodbye and end session.
- **Missing config:** health/config failures surface; build tasks stop rather than faking.

## Known risks / limits

- Twilio signature validation is implemented with WebCrypto and tested against a deterministic vector plus real calls, not the official Twilio Node SDK (chosen to avoid a ~17 MB Node-oriented dependency in Workers). Re-verify against a real Twilio request after any change.
- The local Wrangler AI binding is unavailable in this environment; local dev uses the Workers AI REST endpoint. Production should use the binding; verify on first deploy.
- No call recordings are stored, so the public proof is transcript/protocol evidence, not audio. A human listening test is still required for audio quality.
- D1 rate buckets are best-effort per Worker region; extreme distributed abuse may need Cloudflare Rate Limiting/WAF.
- The public demo code is shared with judges; caps limit damage but do not make the trigger private.
- No authentication for the inbound number; anyone can call and consume minutes up to the caps.
- Browser call requires microphone permission; the fallback is the phone number.
- Pause is encoded as an ellipsis before the target line; the audible effect has not yet been judged by independent listeners.
- Outbound callback delivery outcomes depend on Twilio status callbacks; a lost callback may leave the playbill showing “scheduled/called” until reconciled.
