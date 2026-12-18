# Football Soul

A Next.js site where a new football fan chats with an AI and gets a football soul, plus a player, a legend, a team and a style to follow.

## Setup

Set these env vars (Vercel project settings or `.env.local`):

- `GROQ_API_KEY`: Groq API key.
- `RESULT_SECRET`: 32+ random bytes, for example `openssl rand -hex 32`. It signs share links and keys the device and IP hashes.
- `DATABASE_URL`: Postgres URL (Neon) for the usage counters.
- `GROQ_PRICE_IN_PER_M` and `GROQ_PRICE_OUT_PER_M`: Groq token prices in USD per million tokens, from Groq's pricing page. They drive the $25 monthly cap.

Run `db/schema.sql` once against the database, then `npm run dev`.

Tests: `npm test`.

Rotating `RESULT_SECRET` invalidates every share link and resets the daily counters.

The profile data (`src/data/profiles.json`) is a 2025-26 snapshot: clubs and form go stale.
