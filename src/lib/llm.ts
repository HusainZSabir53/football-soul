import Groq from 'groq-sdk'
import type { Trait } from './traits'

// reask marks an ai message that asks the same question again because the fan's message before it did not answer.
export type ChatMsg = { role: 'ai' | 'user'; text: string; choices?: string[]; trait?: Trait; reask?: true }
export type Usage = { input: number; output: number }
export type ToolDef = { name: string; description: string; parameters: Record<string, unknown> }

export interface Llm {
  callTool(req: {
    system: string
    messages: ChatMsg[]
    tools: ToolDef[]
    force?: string
    deadline?: number // epoch ms the whole request must finish by; the call stops before it
  }): Promise<{ tool: string; args: unknown; usage: Usage }>
}

export class LlmBusyError extends Error {
  constructor(
    message = 'The model is busy (rate limited)',
    readonly usage?: Usage,
  ) {
    super(message)
    this.name = 'LlmBusyError'
  }
}

export class LlmDailyQuotaError extends Error {
  constructor(message = 'The daily request quota is spent') {
    super(message)
    this.name = 'LlmDailyQuotaError'
  }
}

export class LlmFormatError extends Error {
  constructor(
    message = 'The model did not return a valid tool call',
    readonly usage?: Usage,
  ) {
    super(message)
    this.name = 'LlmFormatError'
  }
}

const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b']
const TIMEOUT_MS = 25_000
const DEADLINE_MS = 50_000 // a call's own cap; the request-wide deadline can shorten it
const MIN_ATTEMPT_MS = 5_000
const DAY_S = 86_400
const MAX_WAIT_S = 10
const MAX_MINUTE_WAIT_S = 60
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Models whose daily quota is spent, until this time; exported so tests can reset it.
export const spentUntil = new Map<string, number>()
const isSpent = (model: string) => (spentUntil.get(model) ?? 0) > Date.now()

function retryAfterSeconds(e: unknown): number | undefined {
  const raw = (e as { headers?: { get?: (n: string) => string | null } }).headers?.get?.('retry-after')
  const n = raw == null || raw === '' ? NaN : Number(raw)
  return Number.isFinite(n) ? n : undefined
}

const isDailyQuota = (e: unknown) =>
  /per day|RPD/i.test((e as Error).message ?? '') || (retryAfterSeconds(e) ?? 0) > MAX_MINUTE_WAIT_S

const OPENING = 'The chat has just opened. Say hello and ask your first question.'

export function createGroqLlm(apiKey: string): Llm {
  const groq = new Groq({ apiKey, maxRetries: 0, timeout: TIMEOUT_MS })
  return {
    async callTool({ system, messages, tools, force, deadline: requestDeadline = Infinity }) {
      const deadline = Math.min(Date.now() + DEADLINE_MS, requestDeadline)
      const create = (model: string) =>
        groq.chat.completions.create(
          {
            model,
            temperature: 0.3,
            messages: [
              { role: 'system', content: system },
              ...(messages.length
                ? messages.map((m) => ({
                    role: m.role === 'ai' ? ('assistant' as const) : ('user' as const),
                    content: m.text,
                  }))
                : [{ role: 'user' as const, content: OPENING }]),
            ],
            tools: tools.map((t) => ({ type: 'function', function: t })),
            tool_choice: force ? { type: 'function', function: { name: force } } : 'required',
          },
          { timeout: Math.min(TIMEOUT_MS, deadline - Date.now()) },
        )
      type Res = Awaited<ReturnType<typeof create>>
      // A failed step is either busy (maybe with a retry-after) or a spent model; format errors throw.
      const step = async (model: string): Promise<{ res?: Res; wait?: number }> => {
        try {
          return { res: await create(model) }
        } catch (e) {
          if (e instanceof Groq.APIConnectionTimeoutError) return {}
          if (e instanceof Groq.RateLimitError || (e as { status?: number })?.status === 429) {
            const wait = retryAfterSeconds(e)
            if (isDailyQuota(e)) spentUntil.set(model, Date.now() + (wait ?? DAY_S) * 1000)
            return { wait }
          }
          if (e instanceof Groq.BadRequestError || (e as { status?: number })?.status === 400)
            throw new LlmFormatError('Groq rejected the tool call')
          throw e
        }
      }
      let res: Res | undefined
      let busy: { model: string; wait?: number } | undefined
      for (const model of MODELS) {
        if (isSpent(model)) continue
        if (deadline - Date.now() < MIN_ATTEMPT_MS) break
        const r = await step(model)
        res = r.res
        if (res) break
        if (!isSpent(model)) busy = { model: busy?.model ?? model, wait: busy?.wait ?? r.wait }
      }
      if (!res) {
        if (MODELS.every(isSpent)) throw new LlmDailyQuotaError()
        const wait = busy?.wait
        if (!busy || wait === undefined || wait > MAX_WAIT_S || deadline - Date.now() < wait * 1000 + MIN_ATTEMPT_MS)
          throw new LlmBusyError()
        await sleep(wait * 1000)
        res = (await step(busy.model)).res
        if (!res) throw MODELS.every(isSpent) ? new LlmDailyQuotaError() : new LlmBusyError()
      }
      const usage = { input: res.usage?.prompt_tokens ?? 0, output: res.usage?.completion_tokens ?? 0 }
      const call = res.choices[0]?.message?.tool_calls?.[0]
      if (!call) throw new LlmFormatError('No tool call in the reply', usage)
      let args: unknown
      try {
        args = JSON.parse(call.function.arguments)
      } catch {
        throw new LlmFormatError('Tool arguments are not valid JSON', usage)
      }
      return { tool: call.function.name, args, usage }
    },
  }
}
