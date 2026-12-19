# Football Soul

**New to football and no team yet? Chat with Gaffer and find out who you are as a fan.**

Live at **[football-soul.vercel.app](https://football-soul.vercel.app)**

<p align="center">
  <img src="docs/screenshots/cover.webp" width="240" alt="The cover: What's your football soul? styled like a 1990s matchday programme" />
  &nbsp;
  <img src="docs/screenshots/chat.webp" width="240" alt="A chat with Gaffer, who asks a football scenario with two answers or your own words" />
  &nbsp;
  <img src="docs/screenshots/card.webp" width="270" alt="The result card: The Loyal Guardian, with Harry Kane, Bayern Munich, Alfredo Di Stéfano and set-piece power" />
</p>

## The 15-second ad

<p align="center">
  <a href="docs/ad/football-soul-ad.mp4"><img src="docs/ad/football-soul-ad-preview.gif" width="270" alt="The Football Soul ad: New to football? No team yet? Chat with Gaffer, 8 questions in 2 minutes, GOAL!, then your football soul, player, legend, team and style" /></a>
  <br />
  <sub><a href="docs/ad/football-soul-ad.mp4">Watch it with sound (MP4)</a> · made in code with HyperFrames from real screens of the app</sub>
</p>

## What it does

Gaffer is an AI football mate. He asks 8 to 12 questions that mix football scenarios with life values: talent or grind, loyalty or ambition, heart or head. Tap an answer or write your own.

Then he names your **football soul** and picks four things to follow:

- an active **player** to watch,
- a **legend** who is your twin,
- a **team** to support,
- a **style of play** that fits you.

You get a 9:16 card made for Instagram Stories and WhatsApp, and a link that opens the same result for anyone.

No sign-up. Chats are kept anonymously to improve the game.

## How it works

- **The AI acts only through tool calls.** Each turn the model must call `ask_question`, `give_scores` or `give_result`. Code checks every call, so a bad answer is retried, not shown.
- **Code owns the interview rules.** At least 8 answers before scoring, at most 12 questions, and each question is tagged with one of 8 traits. A question that repeats a trait already asked twice, or nearly repeats an earlier question, gets one retry.
- **Picks come from a hand-built list**, never the model's imagination: 86 players, 38 legends, 53 teams and 10 styles, each scored on the same 8 traits. The fan's scores narrow it to a shortlist, and the model can only choose from that shortlist.
- **Result links can't be forged.** A result is an HMAC-signed token, and the share card is drawn from it on the server and cached by the CDN.
- **It stays cheap to run.** Daily limits per device and per network, a monthly spend cap, and a fallback from `gpt-oss-120b` to smaller free models when the daily quota runs out.

## Built with

Next.js (App Router) · TypeScript · Tailwind · Groq (`openai/gpt-oss-120b`) · Neon Postgres · `next/og` for the cards · Vitest · Vercel

The look is a 1990s matchday programme crossed with a sticker album. The design notes are in [`docs/design.md`](docs/design.md).

## Run it locally

Set these env vars (Vercel project settings or `.env.local`):

- `GROQ_API_KEY`: Groq API key.
- `RESULT_SECRET`: 32+ random bytes, for example `openssl rand -hex 32`. It signs share links and keys the device and IP hashes.
- `DATABASE_URL`: Postgres URL (Neon) for the usage counters.
- `GROQ_PRICE_IN_PER_M` and `GROQ_PRICE_OUT_PER_M`: Groq token prices in USD per million tokens, from Groq's pricing page. They drive the $25 monthly cap.

Run `db/schema.sql` once against the database, then `npm run dev`.

Tests: `npm test`. They mock Groq, so they use no quota.

Rotating `RESULT_SECRET` invalidates every share link and resets the daily counters.

The profile data (`src/data/profiles.json`) is a 2025-26 snapshot: clubs and form go stale.

Working on it with a coding agent? Start with [`AGENTS.md`](AGENTS.md).

## License

MIT. See [LICENSE](LICENSE).
