import { LlmBusyError, LlmFormatError, type ChatMsg, type Llm, type Usage } from './llm'
import { ASK_QUESTION_TOOL, GIVE_SCORES_TOOL, INTERVIEWER_PROMPT } from './prompts'
import { TRAITS, type Trait, type TraitScores } from './traits'

export const MAX_AI_MESSAGES = 12
// Until the fan has given this many answers the model may only ask, so the chat is a real conversation.
export const MIN_ANSWERS = 8
// The chat API rejects any history message longer than this, and an ask goes back in the history.
export const MAX_MESSAGE_CHARS = 500
// After this many re-asks every message counts as an answer, so a chat stays within the 30-message history limit.
export const MAX_REASKS = 3

const reasks = (history: ChatMsg[]) => history.filter((m) => m.role === 'ai' && m.reask).length
export const asks = (history: ChatMsg[]) => history.filter((m) => m.role === 'ai' && !m.reask)
export const answerCount = (history: ChatMsg[]) => history.filter((m) => m.role === 'user').length - reasks(history)

// The chat without off-topic messages and the re-asks they caused, so the pick only quotes real answers.
export function answersOnly(history: ChatMsg[]): ChatMsg[] {
  return history.filter((m, i) => !m.reask && !(m.role === 'user' && history[i + 1]?.reask))
}

export type Turn =
  | { kind: 'ask'; text: string; choices: string[]; trait: Trait; reask?: true }
  | { kind: 'scores'; scores: TraitScores; read: string }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const fits = (v: string) => v.length <= MAX_MESSAGE_CHARS

function parseTurn(tool: string, args: unknown, forced: boolean, mayReask: boolean): Turn | null {
  if (typeof args !== 'object' || args === null) return null
  const a = args as Record<string, unknown>
  if (tool === 'ask_question' && !forced) {
    const { text, choices, trait } = a
    if (!isText(text) || !Array.isArray(choices) || choices.length < 2 || choices.length > 4) return null
    if (!choices.every(isText) || !fits(text) || !choices.every(fits)) return null
    if (!TRAITS.includes(trait as Trait)) return null
    const turn: Turn = { kind: 'ask', text, choices, trait: trait as Trait }
    return a.off_topic === true && mayReask ? { ...turn, reask: true } : turn
  }
  if (tool === 'give_scores') {
    const raw = a.scores as Record<string, unknown> | undefined
    if (typeof raw !== 'object' || raw === null || !isText(a.read)) return null
    const scores = {} as TraitScores
    for (const t of TRAITS) {
      const v = raw[t]
      if (typeof v !== 'number' || !Number.isFinite(v)) return null
      scores[t] = Math.max(-5, Math.min(5, Math.round(v))) + 0
    }
    return { kind: 'scores', scores, read: a.read }
  }
  return null
}

function recap(history: ChatMsg[]): string {
  const ai = asks(history)
  if (!ai.length) return ''
  const asked = ai.map((m, i) => `${i + 1}. [${m.trait ?? 'unknown'}] ${m.text}`)
  const counts = TRAITS.map((t) => `${t} ${ai.filter((m) => m.trait === t).length}`)
  const untouched = TRAITS.filter((t) => !ai.some((m) => m.trait === t))
  return `\n\nQuestions you have already asked, each tagged with its trait:\n${asked.join('\n')}\nQuestions per trait so far: ${counts.join(', ')}.\nTraits not asked yet: ${untouched.join(', ') || 'none'}.\nNever ask about the same idea twice. Your next question must target a trait you have not asked yet. Once all 8 have been asked, target the trait you are least sure about, and never ask any trait more than twice.`
}

const words = (t: string) => new Set(t.toLowerCase().replace(/[\p{Pd}\p{Z}]+/gu, ' ').replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean))

function jaccard(a: string, b: string): number {
  const [x, y] = [words(a), words(b)]
  const shared = [...x].filter((w) => y.has(w)).length
  return shared / (x.size + y.size - shared)
}

// 0.6 catches a reworded repeat (same scenario, one phrase swapped) but not a new scenario on the same trait.
const DUPLICATE_OVERLAP = 0.6

// Returns a note for the retry when the ask repeats the history, or null when it is fine.
function repeatNote(turn: Turn, history: ChatMsg[]): string | null {
  if (turn.kind !== 'ask' || turn.reask) return null
  const ai = asks(history)
  const times = ai.filter((m) => m.trait === turn.trait).length
  const problem = ai.some((m) => jaccard(m.text, turn.text) >= DUPLICATE_OVERLAP)
    ? 'repeated an earlier one'
    : times >= 2
      ? `asked ${turn.trait} a third time`
      : null
  if (!problem) return null
  const count = (t: Trait) => ai.filter((m) => m.trait === t).length
  const fewest = Math.min(...TRAITS.map(count))
  return `\n\nYour last question ${problem}. Ask about one of: ${TRAITS.filter((t) => count(t) === fewest).join(', ')}.`
}

// A second attempt needs this much of the request deadline left.
export const MIN_RETRY_MS = 12_000

export async function nextTurn(
  history: ChatMsg[],
  llm: Llm,
  deadline?: number,
): Promise<{ turn: Turn; usage: Usage }> {
  const forced = asks(history).length >= MAX_AI_MESSAGES
  const tooEarly = !forced && answerCount(history) < MIN_ANSWERS
  const mayReask = history.at(-1)?.role === 'user' && reasks(history) < MAX_REASKS
  const usage: Usage = { input: 0, output: 0 }
  let note = ''
  let repeated: Turn | undefined
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0 && deadline !== undefined && deadline - Date.now() < MIN_RETRY_MS) {
      // Out of time: a repeated question is better than an error.
      if (repeated) return { turn: repeated, usage }
      throw new LlmBusyError()
    }
    try {
      const res = await llm.callTool({
        system: INTERVIEWER_PROMPT + recap(history) + note,
        messages: history,
        tools: [ASK_QUESTION_TOOL, GIVE_SCORES_TOOL],
        force: forced ? 'give_scores' : tooEarly ? 'ask_question' : undefined,
        deadline,
      })
      usage.input += res.usage.input
      usage.output += res.usage.output
      const turn = parseTurn(res.tool, res.args, forced, mayReask)
      if (turn) {
        const repeat = attempt === 0 ? repeatNote(turn, history) : null
        if (!repeat) return { turn, usage }
        note = repeat
        repeated = turn
      }
    } catch (e) {
      if (!(e instanceof LlmFormatError)) throw e
    }
  }
  throw new LlmFormatError()
}
