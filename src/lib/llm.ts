import Groq from 'groq-sdk'
import type { Trait } from './traits'

export type ChatMsg = { role: 'ai' | 'user'; text: string; choices?: string[]; trait?: Trait }
export type Usage = { input: number; output: number }
export type ToolDef = { name: string; description: string; parameters: Record<string, unknown> }

export interface Llm {
  callTool(req: {
    system: string
    messages: ChatMsg[]
    tools: ToolDef[]
    force?: string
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

const MODEL = 'openai/gpt-oss-120b'
const TIMEOUT_MS = 25_000
const MAX_WAIT_S = 10
const MAX_MINUTE_WAIT_S = 60
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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
    async callTool({ system, messages, tools, force }) {
      const create = () =>
        groq.chat.completions.create({
          model: MODEL,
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
        })
      let res
      for (let attempt = 0; ; attempt++) {
        try {
          res = await create()
          break
        } catch (e) {
          if (e instanceof Groq.APIConnectionTimeoutError) throw new LlmBusyError('Groq timed out')
          if (e instanceof Groq.RateLimitError || (e as { status?: number })?.status === 429) {
            if (isDailyQuota(e)) throw new LlmDailyQuotaError()
            const wait = retryAfterSeconds(e)
            if (attempt === 0 && wait !== undefined && wait <= MAX_WAIT_S) {
              await sleep(wait * 1000)
              continue
            }
            throw new LlmBusyError()
          }
          if (e instanceof Groq.BadRequestError || (e as { status?: number })?.status === 400)
            throw new LlmFormatError('Groq rejected the tool call')
          throw e
        }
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
