import { beforeEach, describe, expect, it, vi } from 'vitest'

const { create, ctor } = vi.hoisted(() => ({ create: vi.fn(), ctor: vi.fn() }))

vi.mock('groq-sdk', () => {
  class RateLimitError extends Error {
    status = 429
  }
  class BadRequestError extends Error {
    status = 400
  }
  class Groq {
    static RateLimitError = RateLimitError
    static BadRequestError = BadRequestError
    chat = { completions: { create } }
    constructor(opts: unknown) {
      ctor(opts)
    }
  }
  return { default: Groq }
})

import Groq from 'groq-sdk'
import { LlmBusyError, LlmFormatError, createGroqLlm } from './llm'

type MockErrors = Record<'RateLimitError' | 'BadRequestError', new (m: string) => Error>
const Errors = Groq as unknown as MockErrors

const req = {
  system: 'sys',
  messages: [{ role: 'user' as const, text: 'hi' }],
  tools: [{ name: 'ask_question', description: 'd', parameters: { type: 'object' } }],
}

const reply = (toolCalls: unknown) => ({
  choices: [{ message: { tool_calls: toolCalls } }],
  usage: { prompt_tokens: 12, completion_tokens: 3 },
})

describe('createGroqLlm', () => {
  beforeEach(() => {
    create.mockReset()
    ctor.mockClear()
  })

  it('maps a tool call to tool, args and usage, and sends the right request', async () => {
    create.mockResolvedValue(
      reply([{ function: { name: 'ask_question', arguments: '{"text":"Q","choices":["a","b"]}' } }]),
    )
    const llm = createGroqLlm('key')
    const res = await llm.callTool({
      ...req,
      messages: [{ role: 'ai', text: 'hello', trait: 'heart_head' }, { role: 'user', text: 'hi' }],
      force: 'ask_question',
    })
    expect(res).toEqual({
      tool: 'ask_question',
      args: { text: 'Q', choices: ['a', 'b'] },
      usage: { input: 12, output: 3 },
    })
    expect(ctor).toHaveBeenCalledWith({ apiKey: 'key', maxRetries: 0 })
    const body = create.mock.calls[0][0]
    expect(body.model).toBe('openai/gpt-oss-120b')
    expect(body.temperature).toBe(0.3)
    expect(body.tool_choice).toEqual({ type: 'function', function: { name: 'ask_question' } })
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual(['system', 'assistant', 'user'])
    expect(body.messages[1]).toEqual({ role: 'assistant', content: 'hello' })
  })

  it('requires a tool call when none is forced', async () => {
    create.mockResolvedValue(reply([{ function: { name: 'x', arguments: '{}' } }]))
    await createGroqLlm('key').callTool(req)
    expect(create.mock.calls[0][0].tool_choice).toBe('required')
  })

  it('turns a 429 into LlmBusyError', async () => {
    create.mockRejectedValue(new Errors.RateLimitError('slow down'))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmBusyError)
  })

  it('turns a 400 into LlmFormatError', async () => {
    create.mockRejectedValue(new Errors.BadRequestError('tool_use_failed'))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmFormatError)
  })

  it('throws LlmFormatError when there is no tool call or the arguments are not JSON', async () => {
    create.mockResolvedValueOnce(reply(undefined))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmFormatError)
    create.mockResolvedValueOnce(reply([{ function: { name: 'x', arguments: '{oops' } }]))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmFormatError)
  })

  it('puts the call usage on a format error, so the caller can still count it', async () => {
    create.mockResolvedValueOnce(reply(undefined))
    await expect(createGroqLlm('key').callTool(req)).rejects.toMatchObject({ usage: { input: 12, output: 3 } })
    create.mockResolvedValueOnce(reply([{ function: { name: 'x', arguments: '{oops' } }]))
    await expect(createGroqLlm('key').callTool(req)).rejects.toMatchObject({ usage: { input: 12, output: 3 } })
  })

  it('lets other errors through', async () => {
    create.mockRejectedValue(new Error('network down'))
    await expect(createGroqLlm('key').callTool(req)).rejects.toThrow('network down')
  })
})
