import { checkRequest, recordUsage } from './limits'
import { LlmBusyError, LlmDailyQuotaError, LlmFormatError, type ChatMsg, type Llm, type Usage } from './llm'
import { MAX_MESSAGE_CHARS, answersOnly, nextTurn } from './interview'
import { pickResult } from './pick'
import { scriptedStep } from './scripted'
import type { Profile } from './profiles'
import { signResult } from './resultToken'
import { SHORTLIST_SIZES, shortlist } from './shortlist'
import type { CounterStore } from './store'
import { TRAITS, type Trait } from './traits'

const MAX_MESSAGES = 30
const MAX_CHARS = MAX_MESSAGE_CHARS
const REQUEST_BUDGET_MS = 52_000 // the route's maxDuration is 60s

export interface ChatDeps {
  llm: Llm
  store: CounterStore
  secret: string
  profiles: Profile[]
  now?: () => Date
}

export type ChatReply = { status: number; body: Record<string, unknown> }

const hasEnoughProfiles = (profiles: Profile[]) =>
  (Object.keys(SHORTLIST_SIZES) as (keyof typeof SHORTLIST_SIZES)[]).every(
    (kind) => profiles.filter((p) => p.kind === kind).length >= SHORTLIST_SIZES[kind],
  )

const reply = (status: number, body: Record<string, unknown>): ChatReply => ({ status, body })
const BAD_REQUEST = reply(400, { error: 'bad_request' })

function parseHistory(body: unknown): ChatMsg[] | null {
  const history = (body as { history?: unknown } | null)?.history
  if (!Array.isArray(history) || history.length > MAX_MESSAGES) return null
  const clean: ChatMsg[] = []
  for (const m of history) {
    const { role, text, trait, reask } = (m ?? {}) as { role?: unknown; text?: unknown; trait?: unknown; reask?: unknown }
    if ((role !== 'ai' && role !== 'user') || typeof text !== 'string') return null
    if (text.trim() === '' || text.length > MAX_CHARS) return null
    const msg: ChatMsg = role === 'ai' && TRAITS.includes(trait as Trait) ? { role, text, trait: trait as Trait } : { role, text }
    clean.push(role === 'ai' && reask === true ? { ...msg, reask: true } : msg)
  }
  return clean
}

// With no AI left, the quick-fire script keeps the chat going.
function scripted(history: ChatMsg[], deps: ChatDeps): ChatReply {
  const step = scriptedStep(history, deps.profiles)
  if (step.kind === 'result') return reply(200, { kind: 'result', token: signResult(step.result, deps.secret) })
  const { text, choices, trait } = step.turn
  return reply(200, { kind: 'ask', text, choices, trait, scripted: true })
}

export async function handleChat(
  body: unknown,
  ids: { device: string; ip: string },
  deps: ChatDeps,
): Promise<ChatReply> {
  const history = parseHistory(body)
  if (!history) return BAD_REQUEST

  if (!hasEnoughProfiles(deps.profiles)) return reply(503, { error: 'not_ready' })

  const now = deps.now ?? (() => new Date())
  const verdict = await checkRequest(deps.store, ids, now(), deps.secret)
  if (verdict === 'budget') return scripted(history, deps)
  if (verdict !== 'ok') return reply(429, { error: verdict })

  // Every paid call is counted as it happens, including ones that end in an error.
  const llm: Llm = {
    async callTool(req) {
      try {
        const res = await deps.llm.callTool(req)
        await recordUsage(deps.store, res.usage, now())
        return res
      } catch (e) {
        const usage = (e as { usage?: Usage }).usage
        if (usage) await recordUsage(deps.store, usage, now())
        throw e
      }
    },
  }

  const deadline = Date.now() + REQUEST_BUDGET_MS
  try {
    const { turn } = await nextTurn(history, llm, deadline)
    if (turn.kind === 'ask') {
      const { kind, text, choices, trait, reask } = turn
      return reply(200, reask ? { kind, text, choices, trait, reask } : { kind, text, choices, trait })
    }

    const list = shortlist(turn.scores, deps.profiles)
    const { result } = await pickResult(answersOnly(history), turn.read, list, llm, deadline)
    return reply(200, { kind: 'result', token: signResult(result, deps.secret) })
  } catch (e) {
    if (e instanceof LlmBusyError) return reply(429, { error: 'busy' })
    if (e instanceof LlmDailyQuotaError) return scripted(history, deps)
    if (e instanceof LlmFormatError) return reply(502, { error: 'confused' })
    throw e
  }
}
