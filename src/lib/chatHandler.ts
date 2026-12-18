import { checkRequest, recordUsage } from './limits'
import { LlmBusyError, LlmFormatError, type ChatMsg, type Llm } from './llm'
import { nextTurn } from './interview'
import { pickResult } from './pick'
import type { Profile } from './profiles'
import { signResult } from './resultToken'
import { shortlist } from './shortlist'
import type { CounterStore } from './store'

const MAX_MESSAGES = 30
const MAX_CHARS = 500

export interface ChatDeps {
  llm: Llm
  store: CounterStore
  secret: string
  profiles: Profile[]
  now?: () => Date
}

export type ChatReply = { status: number; body: Record<string, unknown> }

const reply = (status: number, body: Record<string, unknown>): ChatReply => ({ status, body })
const BAD_REQUEST = reply(400, { error: 'bad_request' })

function parseHistory(body: unknown): ChatMsg[] | null {
  const history = (body as { history?: unknown } | null)?.history
  if (!Array.isArray(history) || history.length > MAX_MESSAGES) return null
  const clean: ChatMsg[] = []
  for (const m of history) {
    const { role, text } = (m ?? {}) as { role?: unknown; text?: unknown }
    if ((role !== 'ai' && role !== 'user') || typeof text !== 'string') return null
    if (text.trim() === '' || text.length > MAX_CHARS) return null
    clean.push({ role, text })
  }
  return clean
}

export async function handleChat(
  body: unknown,
  ids: { device: string; ip: string },
  deps: ChatDeps,
): Promise<ChatReply> {
  const history = parseHistory(body)
  if (!history) return BAD_REQUEST

  const now = deps.now ?? (() => new Date())
  const verdict = await checkRequest(deps.store, ids, now())
  if (verdict === 'budget') return reply(503, { error: 'budget' })
  if (verdict !== 'ok') return reply(429, { error: verdict })

  try {
    const { turn, usage } = await nextTurn(history, deps.llm)
    await recordUsage(deps.store, usage, now())
    if (turn.kind === 'ask') return reply(200, { kind: 'ask', text: turn.text, choices: turn.choices })

    const list = shortlist(turn.scores, deps.profiles)
    const picked = await pickResult(history, turn.read, list, deps.llm)
    await recordUsage(deps.store, picked.usage, now())
    return reply(200, { kind: 'result', token: signResult(picked.result, deps.secret) })
  } catch (e) {
    if (e instanceof LlmBusyError) return reply(429, { error: 'busy' })
    if (e instanceof LlmFormatError) return reply(502, { error: 'confused' })
    throw e
  }
}
