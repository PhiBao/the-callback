# The Callback

**A fictional actor preparing for opening night remembers every note you give him and performs the finished scene for you.**

A phone-first interactive play built for the Twilio Voice AI Hackathon (Track 2: The Voice-First NPC).

> Build in progress. This README will be expanded with the full product, architecture, evidence, and submission details in Wave 3.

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

## Twilio check

```bash
pnpm twilio:check
```

Prints only non-secret status (account type, balance, number count/capabilities).
