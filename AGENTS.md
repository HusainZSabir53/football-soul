<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Football Soul

A fan chats with Gaffer, an AI interviewer, and gets a football soul plus a player, legend, team and style picked from `src/data/profiles.json`. Product and design decisions live in `docs/design.md`; read it before changing what the user sees.

### The model only acts through tools

Gaffer answers only through the tools in `src/lib/prompts.ts` (`ask_question`, `give_scores`, `give_result`), with `tool_choice` set to `required` or to the one tool a step forces. Code, not the prompt, owns the rules: the question floor and ceiling and the repeat retry live in `src/lib/interview.ts`, and `src/lib/pick.ts` rejects any pick outside the shortlist. A new rule goes in code with a test; a prompt change alone is a hope.

The `trait` on each question round-trips through the client history and is stripped before anything goes to Groq.

### Groq quota is scarce

The free tier is 100 requests a day per model, shared across every key on the account, so a new key adds nothing. Tests mock `groq-sdk`; keep it that way. Make a live call only when a change cannot be checked any other way, and say so first. `src/lib/llm.ts` falls back from `openai/gpt-oss-120b` to `openai/gpt-oss-20b` to `qwen/qwen3.8-27b` when a model is spent or busy; a new model joins that list only after it handles a named tool call correctly.

`scripts/run-gate.ts` runs the persona gate against the live API and spends real quota: run it with `--dry-run` unless asked.

### Result links and cards

A result is an HMAC-signed token (`src/lib/resultToken.ts`), so a share link cannot be forged. Its limits (soul 40, why 280) are counted in code points, the same unit `src/lib/pick.ts` cuts in: change both together.

Two cards are drawn per token: the 9:16 share and save card (`src/app/r/[token]/card/route.tsx`, at `/r/<token>/card`) and the 1200x630 link preview (`src/app/r/[token]/opengraph-image.tsx`). Both share `src/app/r/[token]/cardData.ts` and are sent with a one-year immutable `Cache-Control`, because a token always draws the same card. Anything that makes a card vary for one token (the date, a counter, a cookie) breaks that header's promise. Both read `assets/fonts`, so each has an `outputFileTracingIncludes` entry in `next.config.ts`.

`/api/chat` sets an httpOnly `fs_mine` cookie to the signature of the browser's latest result; the result page shows that browser the owner view (share, save, "Your …") and everyone else the visitor view ("Their …", "Find your football soul"). `src/proxy.ts` verifies `/r/<token>` and rewrites a bad token to the not-found page with a 404, since the streamed page's own `notFound()` would arrive after a 200.

Rotating `RESULT_SECRET` breaks every share link already sent.

### Profile data

`src/data/profiles.json` is a 2025-26 snapshot: 86 players, 38 legends, 53 teams, 10 styles, men's football only (the owner removed women's profiles and teams). Those counts are pinned in `scripts/check-profiles.ts` and `src/lib/profiles.test.ts`; edit the data and both counts in the same change. Use only popular, real players a new fan will recognise.

### Secrets and deploys

Keys live only in Vercel env vars or a git-ignored `.env.local`; commit with explicit paths. Production deploys run from the CLI (`npx vercel@latest deploy --prod --yes`), since the Vercel project has no git connection: a push alone ships nothing.
