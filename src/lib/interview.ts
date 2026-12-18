import { LlmFormatError, type ChatMsg, type Llm, type Usage } from './llm'
import { ASK_QUESTION_TOOL, GIVE_SCORES_TOOL, INTERVIEWER_PROMPT } from './prompts'
import { TRAITS, type TraitScores } from './traits'

export const MAX_AI_MESSAGES = 12
// Until the fan has given this many answers the model may only ask, so the chat is a real conversation.
export const MIN_ANSWERS = 8
// The chat API rejects any history message longer than this, and an ask goes back in the history.
export const MAX_MESSAGE_CHARS = 500

export type Turn =
  | { kind: 'ask'; text: string; choices: string[] }
  | { kind: 'scores'; scores: TraitScores; read: string }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const fits = (v: string) => v.length <= MAX_MESSAGE_CHARS

function parseTurn(tool: string, args: unknown, forced: boolean): Turn | null {
  if (typeof args !== 'object' || args === null) return null
  const a = args as Record<string, unknown>
  if (tool === 'ask_question' && !forced) {
    const { text, choices } = a
    if (!isText(text) || !Array.isArray(choices) || choices.length < 2 || choices.length > 4) return null
    if (!choices.every(isText) || !fits(text) || !choices.every(fits)) return null
    return { kind: 'ask', text, choices }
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
  const asked = history.filter((m) => m.role === 'ai').map((m, i) => `${i + 1}. ${m.text}`)
  if (!asked.length) return ''
  return `\n\nQuestions you have already asked:\n${asked.join('\n')}\nNever ask about the same idea twice; each new question must explore something you have not asked yet.`
}

export async function nextTurn(
  history: ChatMsg[],
  llm: Llm,
): Promise<{ turn: Turn; usage: Usage }> {
  const forced = history.filter((m) => m.role === 'ai').length >= MAX_AI_MESSAGES
  const tooEarly = !forced && history.filter((m) => m.role === 'user').length < MIN_ANSWERS
  const usage: Usage = { input: 0, output: 0 }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await llm.callTool({
        system: INTERVIEWER_PROMPT + recap(history),
        messages: history,
        tools: [ASK_QUESTION_TOOL, GIVE_SCORES_TOOL],
        force: forced ? 'give_scores' : tooEarly ? 'ask_question' : undefined,
      })
      usage.input += res.usage.input
      usage.output += res.usage.output
      const turn = parseTurn(res.tool, res.args, forced)
      if (turn) return { turn, usage }
    } catch (e) {
      if (!(e instanceof LlmFormatError)) throw e
    }
  }
  throw new LlmFormatError()
}
