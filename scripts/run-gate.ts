import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { createGroqLlm, type ChatMsg, type Llm, type ToolDef, type Usage } from '@/lib/llm'
import { nextTurn } from '@/lib/interview'
import { pickResult } from '@/lib/pick'
import { loadProfiles, validateProfiles, type Kind, type Profile } from '@/lib/profiles'
import type { SoulResult } from '@/lib/resultToken'
import { shortlist } from '@/lib/shortlist'
import { TRAITS, TRAIT_LABELS, type TraitScores } from '@/lib/traits'
import { gateReport, retryBusy, type PersonaRun } from './gate'
import { PERSONAS, type Persona } from './personas'

// Usage: npx tsx --env-file=.env.local scripts/run-gate.ts [--personas N] [--runs N] [--profiles path] [--out path] [--dry-run]
const args = process.argv.slice(2)
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? undefined : args[i + 1]
}
const dryRun = args.includes('--dry-run')
const runsEach = Number(flag('runs') ?? 5)
const personaCount = Number(flag('personas') ?? PERSONAS.length)
const out = flag('out') ?? (dryRun ? 'docs/gate-report.dry-run.md' : 'docs/gate-report.md')
const profilesPath = flag('profiles')
const MAX_CHAT_STEPS = 13

const REPLY_TOOL: ToolDef = {
  name: 'reply',
  description: 'Send your reply to the chat.',
  parameters: {
    type: 'object',
    properties: { text: { type: 'string', description: 'Your reply, one or two short sentences.' } },
    required: ['text'],
  },
}

const VERDICT_TOOL: ToolDef = {
  name: 'verdict',
  description: 'Say whether the result fits the chat.',
  parameters: {
    type: 'object',
    properties: { fits: { type: 'boolean' }, reason: { type: 'string', description: 'One short sentence.' } },
    required: ['fits', 'reason'],
  },
}

const fanSystem = (p: Persona) =>
  `You are playing a person chatting with a football quiz bot. Stay in character and reply as this person, in one or two short, natural sentences. The bot offers tap choices: you may pick one or answer in your own words. Never say you are an AI or a character.\n\nThe person: ${p.brief}`

const JUDGE_SYSTEM = `You judge a football-personality quiz. You get a chat between a quiz bot and a fan, and the result the bot gave the fan, with each picked profile's bio and trait scores. Trait scores run from -5 (the first word) to +5 (the second word): ${TRAITS.map((t) => `${TRAIT_LABELS[t][0]}/${TRAIT_LABELS[t][1]}`).join(', ')}. Decide if the result fits what this fan actually said: compare the fan's own words with each pick's bio and scores, and with the soul name and reason. The reason is the bot's own claim, so don't trust it on its own. Answer by calling the verdict tool.`

const describePick = (label: string, p: Profile | undefined, id: string) =>
  p
    ? `${label}: ${p.name}. ${p.bio} Scores: ${TRAITS.map((t) => `${t} ${p.scores[t]}`).join(', ')}`
    : `${label}: ${id}`

const transcript = (history: ChatMsg[]) =>
  history.map((m) => `${m.role === 'ai' ? 'Bot' : 'Fan'}: ${m.text}`).join('\n')

const FAKE_SCORES = (seed: number): TraitScores =>
  Object.fromEntries(TRAITS.map((t, i) => [t, ((seed * (i + 3)) % 11) - 5])) as TraitScores

// Scripted stand-in for Groq: lets the whole pipeline run with no API calls.
function createFakeLlm(profiles: Profile[]): Llm {
  return {
    async callTool({ system, messages, tools }) {
      const usage = { input: 100, output: 20 }
      const tool = tools[0].name
      if (tool === 'reply') {
        const who = /The person: (.{0,30})/.exec(system)?.[1] ?? 'fan'
        return { tool, args: { text: `As someone who ${who.trim()}... the first one.` }, usage }
      }
      if (tool === 'verdict') return { tool, args: { fits: true, reason: 'Scripted fit.' }, usage }
      if (tool === 'give_result') {
        const ids = (kind: Kind) => profiles.filter((p) => p.kind === kind).map((p) => p.id)
        const pick = (kind: Kind) => ids(kind).find((id) => system.includes(id)) ?? ids(kind)[0]
        return {
          tool,
          args: { soul: 'The Scripted Soul', why: 'You said it yourself, so here we are.', playerId: pick('player'), legendId: pick('legend'), teamId: pick('team'), styleId: pick('style') },
          usage,
        }
      }
      const asked = messages.filter((m) => m.role === 'ai').length
      if (asked < 3)
        return { tool: 'ask_question', args: { text: `Scripted question ${asked + 1}?`, choices: ['One', 'Two'] }, usage }
      const seed = [...(messages.find((m) => m.role === 'user')?.text ?? '')].reduce((n, c) => n + c.charCodeAt(0), 0)
      return { tool: 'give_scores', args: { scores: FAKE_SCORES(seed), read: 'You are a scripted fan.' }, usage }
    },
  }
}

const total: Usage = { input: 0, output: 0 }
const addUsage = (u: Usage) => {
  total.input += u.input
  total.output += u.output
}

async function simulate(persona: Persona, profiles: Profile[], llm: Llm) {
  const history: ChatMsg[] = []
  let result: SoulResult | null = null
  let judgeFits: boolean | null = false
  try {
    for (let step = 0; step < MAX_CHAT_STEPS; step++) {
      const { turn, usage } = await nextTurn(history, llm)
      addUsage(usage)
      if (turn.kind === 'scores') {
        const picked = await pickResult(history, turn.read, shortlist(turn.scores, profiles), llm)
        addUsage(picked.usage)
        result = picked.result
        break
      }
      history.push({ role: 'ai', text: turn.text, choices: turn.choices })
      const fan = await llm.callTool({
        system: fanSystem(persona),
        // The fan sees the chat from its own side: the bot's messages are what it hears.
        messages: history.map((m) => ({
          role: m.role === 'ai' ? 'user' : 'ai',
          text: m.role === 'ai' && m.choices ? `${m.text}\nChoices: ${m.choices.join(' / ')}` : m.text,
        })),
        tools: [REPLY_TOOL],
        force: 'reply',
      })
      addUsage(fan.usage)
      const text = (fan.args as { text?: unknown }).text
      history.push({ role: 'user', text: typeof text === 'string' && text.trim() ? text : '...' })
    }
  } catch (e) {
    console.warn(`  ${persona.name}: run failed, ${e instanceof Error ? e.message : String(e)}`)
  }
  if (result) {
    const r = result
    const pick = (label: string, id: string) => describePick(label, profiles.find((p) => p.id === id), id)
    try {
      const verdict = await llm.callTool({
        system: JUDGE_SYSTEM,
        messages: [
          {
            role: 'user',
            text: `Chat:\n${transcript(history)}\n\nResult:\nSoul: ${r.soul}\n${pick('Player', r.playerId)}\n${pick('Legend', r.legendId)}\n${pick('Team', r.teamId)}\n${pick('Style', r.styleId)}\nWhy (the bot's reason): ${r.why}\n\nDoes this result fit this chat?`,
          },
        ],
        tools: [VERDICT_TOOL],
        force: 'verdict',
      })
      addUsage(verdict.usage)
      judgeFits = (verdict.args as { fits?: unknown }).fits === true
    } catch (e) {
      judgeFits = null
      console.warn(`  ${persona.name}: judge error, ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return { run: { persona: persona.name, adversarial: persona.adversarial, result, judgeFits } satisfies PersonaRun, history }
}

async function main() {
  const profiles = profilesPath ? validateProfiles(JSON.parse(readFileSync(profilesPath, 'utf8'))) : loadProfiles()
  for (const kind of ['player', 'legend', 'team', 'style'] as Kind[])
    if (!profiles.some((p) => p.kind === kind)) throw new Error(`No ${kind} profiles loaded`)

  let llm: Llm
  if (dryRun) llm = createFakeLlm(profiles)
  else {
    const key = process.env.GROQ_API_KEY
    if (!key) throw new Error('GROQ_API_KEY is not set')
    llm = retryBusy(createGroqLlm(key))
  }

  const personas = PERSONAS.slice(0, personaCount)
  const runs: PersonaRun[] = []
  const chats: { run: PersonaRun; history: ChatMsg[] }[] = []
  for (const persona of personas) {
    console.log(`${persona.name}: ${runsEach} runs`)
    for (let i = 0; i < runsEach; i++) {
      const { run, history } = await simulate(persona, profiles, llm)
      runs.push(run)
      if (i === 0) chats.push({ run, history })
    }
  }

  const report = gateReport(runs)
  const names = (id: string) => profiles.find((p) => p.id === id)?.name ?? id
  const spot = [...chats.filter((c) => c.run.adversarial), ...chats.filter((c) => !c.run.adversarial)].slice(0, 5)
  const advJudged = runs.filter((r) => r.adversarial && r.result && r.judgeFits !== null)
  const adversarialFit = advJudged.length
    ? `${Math.round((advJudged.filter((r) => r.judgeFits).length / advJudged.length) * 100)}% of ${advJudged.length} judged runs`
    : 'no judged adversarial runs'
  const lines = [
    `# Persona launch gate: ${report.pass ? 'PASS' : 'FAIL'}${dryRun ? ' (dry run, scripted model)' : ''}`,
    '',
    `- Runs: ${runs.length} (${personas.length} personas x ${runsEach})`,
    `- Judge fit rate: ${Math.round(report.judgeFitRate * 100)}% (judge errors, left out: ${report.judgeErrors})`,
    `- Adversarial judge fit rate: ${adversarialFit}`,
    `- Biggest winner: ${names(report.maxShare.id)} (${report.maxShare.id}), ${Math.round(report.maxShare.share * 100)}% of non-adversarial runs`,
    `- Tokens used: ${total.input} in, ${total.output} out`,
    '',
    '## Failures',
    '',
    ...(report.failures.length ? report.failures.map((f) => `- ${f}`) : ['None.']),
    '',
    '## Stability (share of runs with the persona\'s most common player)',
    '',
    ...Object.entries(report.stability).map(([p, s]) => `- ${p}: ${Math.round(s * 100)}%`),
    '',
    '## Sample chats for spot check',
    '',
    ...spot.flatMap(({ run, history }) => [
      `### ${run.persona}${run.adversarial ? ' (adversarial)' : ''}`,
      '',
      ...history.map((m) => `- ${m.role === 'ai' ? 'Bot' : 'Fan'}: ${m.text}`),
      '',
      run.result
        ? `Result: ${run.result.soul}, player ${names(run.result.playerId)}, legend ${names(run.result.legendId)}, team ${names(run.result.teamId)}, style ${names(run.result.styleId)}. ${run.result.why} (judge: ${run.judgeFits === null ? 'error' : run.judgeFits ? 'fits' : 'does not fit'})`
        : 'Result: none',
      '',
    ]),
  ]
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, lines.join('\n'))
  console.log(`\n${report.pass ? 'PASS' : 'FAIL'}: wrote ${out}`)
  console.log(`Total usage: ${total.input} input tokens, ${total.output} output tokens`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
