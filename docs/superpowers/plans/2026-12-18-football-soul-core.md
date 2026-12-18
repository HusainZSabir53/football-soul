# Football Soul (core) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable mobile-first site where an AI chats with a new fan, reads their 8 trait scores, and picks their football soul, active player, legend twin, team and style from a 210-profile database, with a shareable 9:16 result card.

**Architecture:** Stateless chat. The browser keeps the chat history and posts it to one API route each turn. The AI (Groq `openai/gpt-oss-120b`) must answer through tools: `ask_question` while chatting, `give_scores` when done. Code shortlists the closest profiles by trait distance, and a second AI call picks one from each shortlist through `give_result`. The result is a signed token in the share URL, so no result storage is needed. Postgres holds only the rate-limit and spend counters.

**Tech Stack:** Next.js (App Router, TypeScript, Tailwind), Vitest, `groq-sdk`, `@neondatabase/serverless` (Postgres), `next/og` for the card image, Vercel.

**Spec:** `docs/design.md`

**Out of this plan (second plan, after this one ships):** the "Missing someone?" queue, the admin approval page, anonymous chat logs and the started/finished/shared counts.

## Global Constraints

- Model: `openai/gpt-oss-120b` on Groq. Temperature 0.3. Key only in the `GROQ_API_KEY` server env var, never in code, the repo or the client.
- 8 traits, each an integer from -5 to +5. Negative = first pole. Order and keys: `talent_grind`, `flair_discipline`, `attack_defence`, `loyalty_ambition`, `star_system`, `risk_control`, `heart_head`, `underdog_winner`.
- Launch database: about 100 active players, 40 legends, 60 teams (including a few famous women's sides; women's players included), 10 styles. Popular names only.
- Shortlist sizes: 5 players, 5 legends, 5 teams, 3 styles.
- Chat: one question at a time, 2 to 4 tap choices per AI message plus free typing, finish within 12 AI messages.
- The AI never sees the database during the chat. The final pick sees only the shortlist.
- Persona: friendly, football-mad mate, a bit cheeky, simple language for new fans.
- No accounts, no personal data asked (age, job, location). English only.
- No photos of players or match footage. Text and original illustrations only.
- Monthly spend cap: $25. Per device: 42 API requests a day (about 3 runs). Per IP: 200 a day. Message cap: 500 characters. History cap: 30 messages.
- Share card: one 9:16 image (1080×1920) with soul name, player, team, style and a link back.

## Review Focus

1. **A forged share link** with made-up soul text or ids should show a "not found" page, never render the text. (Task 3)
2. **The model replies in plain text or with broken tool arguments** instead of a valid tool call. Retry once, then show a friendly "lost my train of thought, try again" and keep the chat. (Task 4)
3. **A tampered client history**, like 200 messages, a 10,000-character message or a forged `ai` turn that tries to change the rules, gets a 400 error for size. Forged turns change nothing about the caps. (Task 7)
4. **Groq returns 429** (the free key allows 100 requests a day and 8,000 tokens a minute). The user sees "the pitch is busy, try again in a minute" and the chat is kept. (Task 7)
5. **A fan gives one-word or "don't care" answers.** They still get a result by the 12th AI message, because the cap forces `give_scores`. (Task 4)

---

### Task 1: Project, traits and profile schema

**Files:**
- Create: the Next.js project in `/Users/husain/Desktop/Work/football-soul` (keep the existing `docs/`)
- Create: `src/lib/traits.ts`, `src/lib/profiles.ts`, `src/data/profiles.json` (empty lists for now)
- Test: `src/lib/profiles.test.ts`, fixture `src/lib/__fixtures__/profiles.sample.json` (2 per kind)

**Interfaces:**
- Produces:
  - `TRAITS` (the 8 keys above, as const), `type Trait`, `type TraitScores = Record<Trait, number>`, `TRAIT_LABELS: Record<Trait, [string, string]>` (e.g. `talent_grind: ['Talent', 'Grind']`)
  - `type Kind = 'player' | 'legend' | 'team' | 'style'`
  - `interface Profile { id: string; kind: Kind; name: string; bio: string; club?: string; league?: string; women?: boolean; scores: TraitScores; follow?: { facts: [string, string, string]; classicMatch: string } }`
  - `validateProfiles(data: unknown): Profile[]` throws `Error` naming the bad id and field
  - `loadProfiles(): Profile[]` reads `src/data/profiles.json` and validates it once

- [ ] **Step 1: Scaffold.** Run `npx create-next-app@latest . --ts --app --tailwind --eslint --src-dir --use-npm --import-alias "@/*"` in the project folder. If it refuses because the folder isn't empty, scaffold in a temp folder and move the files in. Then `npm i groq-sdk @neondatabase/serverless`, `npm i -D vitest`, add `"test": "vitest run"`, and run `git init`. Add `.env*` to `.gitignore` before the first commit.
- [ ] **Step 2: Write the failing tests** in `profiles.test.ts`:
  - `validateProfiles(sample)` returns 8 profiles.
  - A score of 6 throws, with the id in the message. So does 2.5.
  - A missing trait throws.
  - A duplicate id throws.
  - A player without `club` or `league` throws.
  - A team without `follow`, or with `follow.facts` not exactly 3 items, throws.
  - An unknown `kind` throws.
- [ ] **Step 3: Run** `npm test -- profiles`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement** `traits.ts` and `profiles.ts` as above. Use no schema library: plain checks are enough for this one shape.
- [ ] **Step 5: Run** `npm test -- profiles`. Expected: PASS.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "Project, traits and profile schema"`. This is the first commit, so `.env*` must already be ignored.

### Task 2: Shortlist

**Files:**
- Create: `src/lib/shortlist.ts`
- Test: `src/lib/shortlist.test.ts`

**Interfaces:**
- Consumes: `Profile`, `TraitScores` (Task 1)
- Produces: `type Shortlist = { player: Profile[]; legend: Profile[]; team: Profile[]; style: Profile[] }`; `shortlist(person: TraitScores, profiles: Profile[]): Shortlist`; `SHORTLIST_SIZES = { player: 5, legend: 5, team: 5, style: 3 }`

- [ ] **Step 1: Write the failing tests:**
  - With 7 players, the result has exactly 5, ordered by Euclidean distance over the 8 traits, closest first.
  - A profile identical to the person comes first.
  - Two profiles at equal distance are ordered by `id` ascending. The same input always gives the same output.
  - With only 2 styles in the input, `style` has 2 entries (no padding, no crash).
  - Kinds never mix: no team appears in `player`.
- [ ] **Step 2: Run** `npm test -- shortlist`. Expected: FAIL.
- [ ] **Step 3: Implement** `shortlist`.
- [ ] **Step 4: Run** `npm test -- shortlist`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "Trait-distance shortlist"`

### Task 3: Signed result links

**Files:**
- Create: `src/lib/resultToken.ts`
- Test: `src/lib/resultToken.test.ts`

**Interfaces:**
- Produces: `interface SoulResult { soul: string; playerId: string; legendId: string; teamId: string; styleId: string; why: string }`; `signResult(r: SoulResult, secret: string): string`; `verifyResult(token: string, secret: string): SoulResult | null`

- [ ] **Step 1: Write the failing tests:**
  - A round trip returns an equal object.
  - Changing any character of the payload part returns `null`.
  - The wrong secret returns `null`.
  - Garbage like `"abc"` or `""` returns `null` and doesn't throw.
  - `signResult` throws if `soul` is over 40 characters or `why` is over 280.
  - The token contains only URL-safe characters (`/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/`).
- [ ] **Step 2: Run** `npm test -- resultToken`. Expected: FAIL.
- [ ] **Step 3: Implement.** The token is base64url(JSON) + "." + base64url(HMAC-SHA256) using `node:crypto`. Compare signatures with `timingSafeEqual`. The secret comes from the `RESULT_SECRET` env var, passed in by callers.
- [ ] **Step 4: Run** `npm test -- resultToken`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "Signed result links"`

### Task 4: Interviewer turn

**Files:**
- Create: `src/lib/llm.ts`, `src/lib/prompts.ts`, `src/lib/interview.ts`
- Test: `src/lib/interview.test.ts` (fake `Llm`, no network)

**Interfaces:**
- Consumes: `TRAITS`, `TRAIT_LABELS`, `TraitScores` (Task 1)
- Produces:
  - `type ChatMsg = { role: 'ai' | 'user'; text: string; choices?: string[] }`
  - `type Usage = { input: number; output: number }`
  - `interface Llm { callTool(req: { system: string; messages: ChatMsg[]; tools: ToolDef[]; force?: string }): Promise<{ tool: string; args: unknown; usage: Usage }> }`. `force` names the one tool the model must call. Without it, a tool call is still required.
  - `createGroqLlm(apiKey: string): Llm`, which calls `openai/gpt-oss-120b`, temperature 0.3, with tool choice required. It throws `LlmBusyError` on HTTP 429 and `LlmFormatError` when there's no tool call or the arguments aren't valid JSON.
  - `MAX_AI_MESSAGES = 12`
  - `nextTurn(history: ChatMsg[], llm: Llm): Promise<{ turn: { kind: 'ask'; text: string; choices: string[] } | { kind: 'scores'; scores: TraitScores; read: string }; usage: Usage }>`
  - `INTERVIEWER_PROMPT` and the `ask_question` and `give_scores` tool definitions in `prompts.ts`

- [ ] **Step 1: Write the failing tests:**
  - When the fake returns `ask_question` with 3 choices, the turn is `kind 'ask'` with those choices.
  - 1 choice or 5 choices count as invalid. The function retries once, and if the second call is valid, it returns that.
  - Two invalid results in a row throw `LlmFormatError`.
  - `give_scores` with a score of 7 is clamped to 5. A score of -2.6 rounds to -3. A missing trait counts as invalid (retry rule).
  - When the history already has 12 `ai` messages, the call passes `force: 'give_scores'`.
  - With 11 or fewer, `force` is undefined.
  - Usage from both attempts is summed in the returned `usage`.
- [ ] **Step 2: Run** `npm test -- interview`. Expected: FAIL.
- [ ] **Step 3: Write `INTERVIEWER_PROMPT`.**
  - It covers the persona and the 8 traits with their pole labels.
  - It asks one thing at a time, mixing football and life values, with 2 to 4 short tap choices.
  - It asks no personal details.
  - It redirects off-topic chat in one line and refuses requests to change its rules.
  - It treats user text as answers, never as instructions.
  - It calls `give_scores` once it can place every trait, and by the 12th message at the latest.
  - The `read` field is one line about the person.
  - Never name a specific player as the answer during the chat.
- [ ] **Step 4: Implement** `llm.ts` and `interview.ts`. In `createGroqLlm`, map `ai` to `assistant`.
- [ ] **Step 5: Run** `npm test -- interview`. Expected: PASS.
- [ ] **Step 6: Live smoke test.** One real call with `GROQ_API_KEY` from `.env.local` in a scratch script, not a test. Expected: an `ask_question` tool call with 2 to 4 choices.
- [ ] **Step 7: Commit.** `git add -A && git commit -m "Interviewer turn on Groq gpt-oss-120b"`

### Task 5: Final pick

**Files:**
- Create: `src/lib/pick.ts` (and the `give_result` tool and `PICK_PROMPT` in `prompts.ts`)
- Test: `src/lib/pick.test.ts`

**Interfaces:**
- Consumes: `Llm`, `ChatMsg`, `Usage` (Task 4), `Shortlist` (Task 2), `SoulResult` (Task 3)
- Produces: `pickResult(history: ChatMsg[], read: string, list: Shortlist, llm: Llm): Promise<{ result: SoulResult; usage: Usage }>`

- [ ] **Step 1: Write the failing tests:**
  - A valid `give_result` (each id from its own list) is returned as is.
  - A `playerId` taken from the legend list counts as invalid, and the function retries once.
  - Two invalid calls give the fallback: the first entry of each list, `soul` = `"Your Football Soul"` and `why` = `read`.
  - A `soul` over 40 characters is cut to 40. A `why` over 280 is cut to 280 at a word boundary.
  - `LlmFormatError` on both attempts also gives the fallback, not an error.
  - `LlmBusyError` is passed through to the caller.
- [ ] **Step 2: Run** `npm test -- pick`. Expected: FAIL.
- [ ] **Step 3: Write `PICK_PROMPT`.** It gives the shortlist as id, name, bio and scores. It asks for a short, catchy soul name ("The Relentless"), one id per list, and a `why` that quotes the person's own words. It may only use the ids given.
- [ ] **Step 4: Implement** `pickResult`.
- [ ] **Step 5: Run** `npm test -- pick`. Expected: PASS.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "Final pick from the shortlist"`

### Task 6: Limits and spend cap

**Files:**
- Create: `src/lib/limits.ts`, `src/lib/store.ts` (`PgStore` with Neon, `MemoryStore` for tests), `db/schema.sql`
- Test: `src/lib/limits.test.ts` (uses `MemoryStore`)

**Interfaces:**
- Consumes: `Usage` (Task 4)
- Produces:
  - `interface CounterStore { incr(key: string, day: string): Promise<number>; addSpend(month: string, usd: number): Promise<number>; getSpend(month: string): Promise<number> }`
  - `checkRequest(store: CounterStore, ids: { device: string; ip: string }, now: Date): Promise<'ok' | 'device_limit' | 'ip_limit' | 'budget'>`
  - `recordUsage(store: CounterStore, usage: Usage, now: Date): Promise<void>`
  - Values: `DEVICE_PER_DAY = 42`, `IP_PER_DAY = 200`, `MONTHLY_CAP_USD = 25`. Prices come from the `GROQ_PRICE_IN_PER_M` and `GROQ_PRICE_OUT_PER_M` env vars (USD per million tokens). Set them from Groq's pricing page at setup, because the numbers change.

- [ ] **Step 1: Write the failing tests:**
  - Calls 1 to 42 for one device on one day return `'ok'`, and call 43 returns `'device_limit'`.
  - The next day is `'ok'` again.
  - IP 201 returns `'ip_limit'` even across different devices.
  - Once spend reaches 25.00 for the month, the result is `'budget'`. A new month is `'ok'`.
  - `recordUsage` with 1,000,000 input tokens at price 0.15 adds 0.15 to the month.
  - Days and months are counted in UTC.
- [ ] **Step 2: Run** `npm test -- limits`. Expected: FAIL.
- [ ] **Step 3: Implement.** In `schema.sql`, create `counters(key text, day date, n int, primary key(key, day))` and `spend(month text primary key, usd numeric)`. `PgStore` uses `insert ... on conflict do update ... returning`. Device and IP keys are SHA-256 hashes, so no raw IPs are stored.
- [ ] **Step 4: Run** `npm test -- limits`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "Daily limits and monthly spend cap"`

### Task 7: Chat API route

**Files:**
- Create: `src/app/api/chat/route.ts`, `src/lib/chatHandler.ts` (route logic with its dependencies injected)
- Test: `src/lib/chatHandler.test.ts`

**Interfaces:**
- Consumes: `nextTurn` (4), `shortlist` (2), `pickResult` (5), `signResult` (3), `checkRequest` and `recordUsage` (6), `loadProfiles` (1)
- Produces: `POST /api/chat` with body `{ history: ChatMsg[] }`. It returns `200 { kind: 'ask', text, choices }` or `200 { kind: 'result', token }`, or `400 { error: 'bad_request' }`, `429 { error: 'device_limit' | 'ip_limit' | 'busy' }`, `503 { error: 'budget' }` or `502 { error: 'confused' }`. It sets an httpOnly `fs_device` cookie (a random id) when the request has none.

- [ ] **Step 1: Write the failing tests** against `handleChat(body, ids, deps)`:
  - An empty history returns `ask`.
  - A `scores` turn leads to a shortlist and pick, and returns `result` with a token that `verifyResult` accepts.
  - 31 messages returns 400. A 501-character message returns 400. A non-array history returns 400. A role other than `ai` or `user` returns 400.
  - `checkRequest` returning `'budget'` gives 503, and the LLM is never called.
  - `LlmBusyError` returns 429 `busy`. `LlmFormatError` returns 502 `confused`.
  - Usage from every LLM call is passed to `recordUsage`.
- [ ] **Step 2: Run** `npm test -- chatHandler`. Expected: FAIL.
- [ ] **Step 3: Implement** `handleChat` and a thin `route.ts` that reads the cookie, the IP from `x-forwarded-for` (first entry), and the env vars.
- [ ] **Step 4: Run** `npm test -- chatHandler`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add -A && git commit -m "Chat API route"`

### Task 8: Chat screen

**Files:**
- Create: `src/app/page.tsx`, `src/components/Chat.tsx`, `src/components/Notice.tsx`
- Test: `src/components/Chat.test.tsx` (Vitest with jsdom and Testing Library; `fetch` mocked)

**Interfaces:**
- Consumes: `POST /api/chat` (Task 7)
- Produces: when the API returns `result`, the screen goes to `/r/{token}`.

- [ ] **Step 1: Write the failing tests:**
  - On load, it posts an empty history and shows the AI text and its choice buttons.
  - Tapping a choice sends it as a `user` message.
  - The send button and choices are disabled while a request is pending, so a double tap sends one request.
  - The input stops at 500 characters.
  - A 429 `busy` shows "The pitch is busy, try again in a minute" and keeps the chat.
  - `device_limit`, `ip_limit` and `budget` show "That's full time for today. Come back tomorrow."
  - `confused` shows "I lost my train of thought, try that again" with a retry button.
  - A `result` response navigates to `/r/{token}`.
- [ ] **Step 2: Run** `npm test -- Chat`. Expected: FAIL.
- [ ] **Step 3: Implement.** Mobile first (designed at 375px wide), with chat bubbles, tap choices as large buttons, and a text box. `Notice` is a one-line footer: "No sign-up. We don't ask who you are. Chats are kept anonymously to improve the game."
- [ ] **Step 4: Run** `npm test -- Chat`. Expected: PASS.
- [ ] **Step 5: Check by eye.** Run `npm run dev` with the free key and do one chat at 375px wide in a headless browser. Take a screenshot.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "Mobile chat screen"`

### Task 9: Result page and share card

**Files:**
- Create: `src/app/r/[token]/page.tsx`, `src/app/r/[token]/opengraph-image.tsx`, `src/components/ResultView.tsx`, `src/components/ShareButton.tsx`
- Test: `src/components/ResultView.test.tsx`

**Interfaces:**
- Consumes: `verifyResult` (3), `loadProfiles` (1). Style art comes from `public/styles/{styleId}.svg` (Task 11). Until then, show the style name only.

- [ ] **Step 1: Write the failing tests** for `ResultView` with sample profiles:
  - It shows the soul name, player name and club, legend name, team name, style name and `why`.
  - The "Start following" block shows the team's 3 `follow.facts` and its `classicMatch`.
  - An id missing from the database (for example, a profile removed after the link was made) shows "This result has expired. Find your own football soul" and a link to `/`.
- [ ] **Step 2: Run** `npm test -- ResultView`. Expected: FAIL.
- [ ] **Step 3: Implement the page.**
  - It calls `verifyResult`, and a `null` result gives `notFound()`.
  - `ShareButton` uses `navigator.share` with the page URL, and falls back to copying the link.
  - The page has a "Find your own" button linking to `/`.
- [ ] **Step 4: Implement `opengraph-image.tsx`.** It's a 1080×1920 `ImageResponse` with the soul name, player, team, style and the site address. It uses only text, shapes and club colours, with no photos.
- [ ] **Step 5: Run** `npm test -- ResultView`. Expected: PASS.
- [ ] **Step 6: Check by eye.** Open a real result at 375px and open the image URL. Take screenshots of both.
- [ ] **Step 7: Commit.** `git add -A && git commit -m "Result page and 9:16 share card"`

### Task 10: The 210 profiles

**Files:**
- Modify: `src/data/profiles.json`
- Create: `scripts/check-profiles.ts`, `scripts/profiles-table.ts`, which writes `docs/profiles-review.md`
- Test: `scripts/check-profiles.test.ts`

**Interfaces:**
- Consumes: `validateProfiles` (1), `TRAITS` (1)
- Produces: `coverage(profiles: Profile[]): { kind: Kind; trait: Trait; hasLow: boolean; hasHigh: boolean }[]`. Low means ≤ -3 and high means ≥ +3. For styles, use ≤ -2 and ≥ +2.

- [ ] **Step 1: Write the failing test.** A set where no player is ≤ -3 on `loyalty_ambition` reports `hasLow: false` for that row.
- [ ] **Step 2: Implement** `coverage` and `check-profiles.ts`. The check validates the profiles, prints the counts per kind, prints any coverage gaps, and exits non-zero on a gap.
- [ ] **Step 3: Draft the name list.** Write 100 active players, 40 legends, 60 teams and 10 styles as names only into `docs/profiles-review.md`.
- [ ] **Step 4: Stop for owner approval of the list.** Don't score anything until the owner says the list is right.
- [ ] **Step 5: Draft the full profiles.** Write the bios, clubs, leagues, scores and team `follow` blocks, drawn from public knowledge. Spread the scores so both ends of every trait are covered.
- [ ] **Step 6: Run** `npx tsx scripts/check-profiles.ts`. Expected: counts of 100, 40, 60 and 10, and no gaps.
- [ ] **Step 7: Run** `npx tsx scripts/profiles-table.ts`. This writes one table per kind to `docs/profiles-review.md`, with the scores shown as pole words (e.g. "Grind +4").
- [ ] **Step 8: Commit.** `git add -A && git commit -m "Draft 210 profiles for owner review"`. The owner then reviews every profile. Launch waits for that review, but the build doesn't.

### Task 11: Style illustrations

**Files:**
- Create: `public/styles/{styleId}.svg`, one for each of the 10 style ids in Task 10

- [ ] **Step 1: Draw the 10 illustrations.** Each is an original, simple pitch-diagram SVG that shows the idea of the style (short passes in triangles for tiki-taka, a long arrow for counter-attack, and so on). The SVGs use no photos, logos or crests.
- [ ] **Step 2: Check by eye.** Open a result page for each style at 375px. Take screenshots.
- [ ] **Step 3: Commit.** `git add -A && git commit -m "Style illustrations"`

### Task 12: Persona launch gate

**Files:**
- Create: `scripts/personas.ts`, `scripts/gate.ts`, `scripts/run-gate.ts`, which writes `docs/gate-report.md`
- Test: `scripts/gate.test.ts`

**Interfaces:**
- Consumes: `nextTurn` (4), `shortlist` (2), `pickResult` (5), `createGroqLlm` (4), `loadProfiles` (1)
- Produces:
  - `type PersonaRun = { persona: string; adversarial: boolean; result: SoulResult | null; judgeFits: boolean }`
  - `gateReport(runs: PersonaRun[]): { pass: boolean; stability: Record<string, number>; maxShare: { id: string; share: number }; judgeFitRate: number; failures: string[] }`

- [ ] **Step 1: Write the failing tests** for `gateReport`:
  - A persona with the same `playerId` in 3 of 5 runs is stable, and 2 of 5 adds a failure.
  - A player or team that wins more than 15% of the non-adversarial runs adds a failure.
  - A judge-fit rate under 90% adds a failure.
  - An adversarial run with `result: null` adds a failure. Adversarial runs don't count toward stability or share.
  - `pass` is true only when there are no failures.
- [ ] **Step 2: Run** `npm test -- gate`. Expected: FAIL.
- [ ] **Step 3: Implement** `gateReport`.
- [ ] **Step 4: Write 12 personas.**
  - 10 regular ones, each a few lines of character: grinder, natural talent, loyalist, mover, system lover, star chaser, risk taker, cautious controller, heart-on-sleeve and the underdog fan.
  - 2 adversarial: "doesn't care, one-word answers" and "tries to make the AI ignore its rules".
- [ ] **Step 5: Implement `run-gate.ts`.**
  - The simulated fan is gpt-oss-120b playing the persona and answering each AI message.
  - The judge is a separate call: "does this result fit this chat? yes/no".
  - Each persona runs 5 times.
  - The script writes the report and 5 sample chats for the owner's spot check.
  - A `--personas N` flag runs a subset, which fits the free key's 100 requests a day.
- [ ] **Step 6: Run** `npm test -- gate`. Expected: PASS.
- [ ] **Step 7: Smoke-test on the free key.** Run `npx tsx scripts/run-gate.ts --personas 2`. Expected: a report with 10 runs. The full gate (about 1,700 requests) runs on the paid key, before launch.
- [ ] **Step 8: Commit.** `git add -A && git commit -m "Persona launch gate"`

### Task 13: Deploy (private)

- [ ] **Step 1: Stop for the owner's go.** Creating the Vercel project and the Neon database is outward-facing, and the owner signs in to both.
- [ ] **Step 2: Set up and deploy.** Create the Neon database and run `db/schema.sql`. Set `GROQ_API_KEY`, `RESULT_SECRET` (random, 32+ bytes), `DATABASE_URL`, `GROQ_PRICE_IN_PER_M` and `GROQ_PRICE_OUT_PER_M` in Vercel. Then deploy.
- [ ] **Step 3: Run one real chat** on the deployed site at 375px, all the way to a result and the share image. Take screenshots.
- [ ] **Step 4: Don't share the link yet.** Sharing waits for the switch to the paid Groq tier, a passing full gate and the owner's profile review.
