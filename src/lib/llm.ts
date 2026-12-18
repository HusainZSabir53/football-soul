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
const OPENING = 'The chat has just opened. Say hello and ask your first question.'

export function createGroqLlm(apiKey: string): Llm {
  const groq = new Groq({ apiKey, maxRetries: 0 })
  return {
    async callTool({ system, messages, tools, force }) {
      let res
      try {
        res = await groq.chat.completions.create({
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
      } catch (e) {
        if (e instanceof Groq.RateLimitError || (e as { status?: number })?.status === 429)
          throw new LlmBusyError()
        if (e instanceof Groq.BadRequestError || (e as { status?: number })?.status === 400)
          throw new LlmFormatError('Groq rejected the tool call')
        throw e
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
