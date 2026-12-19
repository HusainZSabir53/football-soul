# Football Soul: design

## Intent
A mobile-first website for people who are new to football and have no team yet. An AI talks with them freely about football and life (talent or hard work, loyalty or ambition, flair or discipline). At the end it tells them their **football soul**, one **active player to follow**, one **legend as their soul twin**, one **team to follow** and their **style** of play. It should feel like a chat with a football-mad friend, and the result should be something they want to post.

## Goals
- A new fan finishes in about 10 to 12 messages and gets a result they feel is about them.
- The result is a recommendation they can act on: a player, team and style they can find and watch today.
- The result card is shareable (single 9:16 image plus link).
- The database grows: a fan can name a popular player or team we don't have, and it is queued for approval.

## Non-goals
- No accounts, no login, no personal data (age, job, location). Values questions only.
- No live scores, stats dashboards or match analysis.
- No thousands of players. Only popular players and teams.
- English only at launch.
- No payments. Free to use.
- No vector database. Matching is on numeric trait scores, which plain code does on 210 rows.

## Anti-goals (failure even if it technically works)
- The same few names (Messi, Ronaldo, Haaland) win for most people.
- The AI names someone outside the database or invents facts about a player.
- A result that doesn't match what the person said in the chat.

## The database (launch scope)
About 86 active stars, 38 legends, 53 teams (top clubs and big national teams), 10 styles. Women's profiles removed at the owner's request (2026-12-18). Each entry is scored on the same 8 traits, each from -5 to +5:

Talent to Grind, Flair to Discipline, Attack to Defence, Loyalty to Ambition, Star power to Team system, Risk to Control, Heart to Cool head, Underdog to Winner.

Each entry also has a short bio (one or two lines), and players and teams carry their club and league. The builder drafts every profile from public sources and spreads the scores so both ends of every trait are covered. The owner reviews every profile before launch.

## Approaches considered
1. **Scored interview with AI on top.** Tagged question bank, AI picks and rewords questions, code matches by trait distance. Consistent, cheap, testable.
2. **Fully free conversation (chosen by the owner).** The AI chats freely and decides the match itself. Feels the most magical.
3. **Fixed quiz without AI at run time.** Cheapest, but not the AI interviewer the owner wants. Rejected: "we will use AI, nothing is fixed."

The owner chose approach 2 knowing the trade-offs: the same person can get different results on a retry, the AI can drift or invent, and it is harder to test.

Then the free model's limits (8,000 tokens a minute) ruled out sending the whole database with every message. The owner approved a **shortlist variant of approach 2**: the AI still runs the whole conversation and makes the final pick, but code narrows the database to the closest fits first. This uses about a third of the tokens, keeps results steadier, and makes it harder for the same names to win every time.

## How it works
1. **Chat.** The AI gets only the persona and the 8 trait definitions (about 1 to 1.5k tokens), never the database. Persona: a friendly, football-mad mate, a bit cheeky, simple language for new fans. It asks one thing at a time, covers the traits, and offers 2 to 4 tap choices per message plus room to type freely. It finishes within about 12 of its messages.
2. **Read the person.** When it has enough, the AI calls a `give_scores` tool with the person's 8 trait scores (-5 to +5) and a one-line read of them.
3. **Shortlist.** Code finds the closest 5 active players, 5 legends, 5 teams and 3 styles by trait distance.
4. **Final pick.** The AI gets the shortlist (ids, scores, bios, about 2k tokens) and the chat, and calls a `give_result` tool: a soul name, one id from each shortlist, and a short reason that quotes what the person said. The server rejects any id not on the shortlist and asks again once. If it fails again, the closest match from each list is used.
5. The tool calls are the only way a result is created, so the AI cannot name someone outside the database.

Low temperature throughout. The full chat is sent each turn.

**Quick-fire fallback.** When every model's daily quota or the monthly budget is spent, code takes over with no AI (`src/lib/scripted.ts`): a fixed tap-only question for each trait the chat hasn't covered yet, then a result scored from the taps. The soul name is built from the two strongest traits, and the reason quotes two of the person's answers. The text box and mic are hidden in this mode.

## Experience (mobile first)
- Opens straight into the chat. Short AI messages, tap choices, and a box to type in your own words.
- Result screen: soul name, player, legend twin, team, style, and why. A "start following" block with three things to know and a classic game to watch. A share button.
- Share card: one 9:16 image with the soul name, player, team and style, and a link back.
- "Missing someone?" box: the fan types a popular player or team. The AI drafts a profile and it goes into a queue. Nothing goes live until the owner approves it.

## Constraints
- Cost: free to users. Each run is capped at about 12 AI messages, each device gets a few runs a day, and there is a monthly spend cap of $25.
- Privacy: no accounts, no personal data asked. Chats are kept only as anonymous logs for testing and quality, and a notice says so.
- Facts about players come from free public sources, and the owner reviews every profile.
- Photos and match footage are licensed, so the product uses text and original illustrations only, not photos of players.
- The Groq API key lives only in a server environment variable, never in code or the repo.

## Tech
- **Model (owner's choice):** `openai/gpt-oss-120b` on Groq. Build and test on the owner's free key with these limits: 100 requests a day and 8,000 tokens a minute. Switch to the paid Groq tier before the link goes to anyone else. It's the same model, so only the key changes.
- **Site (builder's call):** Next.js, mobile first, on Vercel. The share card image is generated on the server.
- **Profiles (builder's call):** a JSON file of about 210 profiles in the repo. Approved suggestions are stored in the database and merged with the file when profiles load.
- **Database (builder's call):** a small Postgres database for the suggestion queue, approved additions, anonymous logs and counts. Only needed once those parts are built.

## Calls made after the builder check (builder's calls, owner can change)
- **Launch gate for results.** Run each of about 12 AI-played personas 5 times. Pass if the same persona gets the same player in at least 3 of 5 runs, no single player or team wins more than 15% of all runs, and an AI judge plus an owner spot check agree that the result fits what the persona said. If it fails, first re-spread the profile scores, then add a server check that drops an over-picked name from the shortlist.
- **Testing on the free key.** Persona runs use about 13 requests each, so the full gate (60 runs) needs the paid tier or several days of the free key. Early checks can run a few personas a day on the free key.
- **Limits.** A few runs a day per device (cookie plus IP), a global monthly spend cap ($25) that switches new chats off with a friendly "back tomorrow" page, and a length cap on every message.
- **Share link.** The card links to a result page whose address carries the result ids, so no result storage is needed. The page has its own 9:16 image and works without the chat.
- **Missing-someone queue.** A fan sees "queued, thanks". The owner approves on one password-protected admin page. Rate limit and length cap on the box; the AI is told to treat the typed name as data, not instructions.
- **Trait scores.** The AI drafts them, the owner reviews every one. Launch waits for the review.
- **Off-topic and adversarial chat.** The AI gives a short redirect, refuses abusive or injection attempts, and still gives a result at the turn cap based on what it has.
- **Art.** Ten style illustrations plus text-only cards. No photos.
- **Analytics.** Anonymous counts only: started, finished, shared.

## Left to the builder
Exact persona and prompt wording, the 10 styles, choosing the 86 active players, 38 legends and 53 teams (owner approves the list), visual design, database provider, rate-limit mechanism, the notice text.
