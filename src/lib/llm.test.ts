import { beforeEach, describe, expect, it, vi } from 'vitest'

const { create, ctor } = vi.hoisted(() => ({ create: vi.fn(), ctor: vi.fn() }))

vi.mock('groq-sdk', () => {
  class RateLimitError extends Error {
    status = 429
    headers: Headers
    constructor(message: string, headers: Record<string, string> = {}) {
      super(message)
      this.headers = new Headers(headers)
    }
  }
  class APIConnectionTimeoutError extends Error {}
  class BadRequestError extends Error {
    status = 400
  }
  class Groq {
    static RateLimitError = RateLimitError
    static BadRequestError = BadRequestError
    static APIConnectionTimeoutError = APIConnectionTimeoutError
    chat = { completions: { create } }
    constructor(opts: unknown) {
      ctor(opts)
    }
  }
  return { default: Groq }
})

import Groq from 'groq-sdk'
import { LlmBusyError, LlmDailyQuotaError, LlmFormatError, createGroqLlm, spentUntil } from './llm'

type MockErrors = Record<'RateLimitError' | 'BadRequestError' | 'APIConnectionTimeoutError', new (m: string, h?: Record<string, string>) => Error>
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

const ok = reply([{ function: { name: 'x', arguments: '{}' } }])
const daily = () =>
  new Errors.RateLimitError('Rate limit reached on requests per day (RPD): Limit 100, Used 100', { 'retry-after': '82000' })
const busy = (retryAfter = '30') => new Errors.RateLimitError('tokens per minute (TPM)', { 'retry-after': retryAfter })
const models = () => create.mock.calls.map((c) => c[0].model)

describe('createGroqLlm', () => {
  beforeEach(() => {
    create.mockReset()
    ctor.mockClear()
    spentUntil.clear()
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
    expect(ctor).toHaveBeenCalledWith({ apiKey: 'key', maxRetries: 0, timeout: 25_000 })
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
    expect(create).toHaveBeenCalledTimes(3)
  })

  it.each([
    ['the message says requests per day', 'Rate limit reached on requests per day (RPD): Limit 100, Used 100', { 'retry-after': '30' }],
    ['retry-after is longer than a minute', 'Rate limit reached', { 'retry-after': '82000' }],
  ])('turns a 429 into LlmDailyQuotaError when %s', async (_, message, headers) => {
    create.mockRejectedValue(new Errors.RateLimitError(message, headers))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmDailyQuotaError)
    expect(create).toHaveBeenCalledTimes(3)
  })

  it('waits a short retry-after and retries once', async () => {
    vi.useFakeTimers()
    try {
      create
        .mockRejectedValueOnce(busy('4'))
        .mockRejectedValueOnce(busy('4'))
        .mockRejectedValueOnce(busy('4'))
        .mockResolvedValueOnce(ok)
      const p = createGroqLlm('key').callTool(req)
      await vi.advanceTimersByTimeAsync(3900)
      expect(create).toHaveBeenCalledTimes(3)
      await vi.advanceTimersByTimeAsync(200)
      await expect(p).resolves.toMatchObject({ tool: 'x' })
      expect(models()).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-120b'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('gives up with busy when the retry is rate limited again, after one retry only', async () => {
    vi.useFakeTimers()
    try {
      create.mockRejectedValue(busy('2'))
      const p = createGroqLlm('key').callTool(req)
      const assertion = expect(p).rejects.toBeInstanceOf(LlmBusyError)
      await vi.advanceTimersByTimeAsync(5000)
      await assertion
      expect(create).toHaveBeenCalledTimes(4)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not wait for a retry-after between 10 and 60 seconds', async () => {
    create.mockRejectedValue(busy('30'))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmBusyError)
    expect(create).toHaveBeenCalledTimes(3)
  })

  it('turns a timeout into LlmBusyError', async () => {
    create.mockRejectedValue(new Errors.APIConnectionTimeoutError('Request timed out.'))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmBusyError)
  })

  it('turns a 400 into LlmFormatError', async () => {
    create.mockRejectedValue(new Errors.BadRequestError('tool_use_failed'))
    await expect(createGroqLlm('key').callTool(req)).rejects.toBeInstanceOf(LlmFormatError)
    expect(create).toHaveBeenCalledTimes(1)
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

  it('uses the next model when the first hits its daily quota, and skips it on the next call', async () => {
    create.mockRejectedValueOnce(daily()).mockResolvedValue(ok)
    const llm = createGroqLlm('key')
    await expect(llm.callTool(req)).resolves.toMatchObject({ tool: 'x', usage: { input: 12, output: 3 } })
    await llm.callTool(req)
    expect(models()).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'openai/gpt-oss-20b'])
  })

  it('uses the next model right away when the first is busy, without marking it spent', async () => {
    create.mockRejectedValueOnce(busy()).mockResolvedValue(ok)
    const llm = createGroqLlm('key')
    await llm.callTool(req)
    await llm.callTool(req)
    expect(models()).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'])
  })

  it('throws the daily error without any request when every model is spent', async () => {
    create.mockRejectedValue(daily())
    const llm = createGroqLlm('key')
    await expect(llm.callTool(req)).rejects.toBeInstanceOf(LlmDailyQuotaError)
    create.mockClear()
    await expect(llm.callTool(req)).rejects.toBeInstanceOf(LlmDailyQuotaError)
    expect(create).not.toHaveBeenCalled()
  })

  it('forgets a spent model after its retry-after', async () => {
    vi.useFakeTimers()
    try {
      create.mockRejectedValueOnce(daily()).mockResolvedValue(ok)
      const llm = createGroqLlm('key')
      await llm.callTool(req)
      await vi.advanceTimersByTimeAsync(82_001_000)
      await llm.callTool(req)
      expect(models()).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'openai/gpt-oss-120b'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('treats a timeout like busy and tries the next model', async () => {
    create.mockRejectedValueOnce(new Errors.APIConnectionTimeoutError('Request timed out.')).mockResolvedValue(ok)
    await expect(createGroqLlm('key').callTool(req)).resolves.toMatchObject({ tool: 'x' })
    expect(models()).toEqual(['openai/gpt-oss-120b', 'openai/gpt-oss-20b'])
  })

  it('stays within 50 seconds when every model times out', async () => {
    vi.useFakeTimers()
    try {
      create.mockImplementation(
        (_body, opts: { timeout: number }) =>
          new Promise((_, reject) =>
            setTimeout(() => reject(new Errors.APIConnectionTimeoutError('Request timed out.')), opts.timeout),
          ),
      )
      const p = createGroqLlm('key').callTool(req)
      const assertion = expect(p).rejects.toBeInstanceOf(LlmBusyError)
      await vi.advanceTimersByTimeAsync(60_000)
      await assertion
      expect(create).toHaveBeenCalledTimes(2)
      expect(create.mock.calls.map((c) => c[1].timeout)).toEqual([25_000, 25_000])
    } finally {
      vi.useRealTimers()
    }
  })

  it('caps each call at the time left on the request deadline', async () => {
    vi.useFakeTimers()
    try {
      create.mockImplementation(
        (_body, opts: { timeout: number }) =>
          new Promise((_, reject) =>
            setTimeout(() => reject(new Errors.APIConnectionTimeoutError('Request timed out.')), opts.timeout),
          ),
      )
      const start = Date.now()
      const p = createGroqLlm('key').callTool({ ...req, deadline: start + 30_000 })
      const assertion = expect(p).rejects.toBeInstanceOf(LlmBusyError)
      await vi.advanceTimersByTimeAsync(60_000)
      await assertion
      // 25s, then only 5s left: one more try, and nothing past the deadline.
      expect(create.mock.calls.map((c) => c[1].timeout)).toEqual([25_000, 5_000])
      expect(Date.now() - start).toBeLessThanOrEqual(60_000)
    } finally {
      vi.useRealTimers()
    }
  })

  it('makes no request when the request deadline is nearly gone', async () => {
    await expect(createGroqLlm('key').callTool({ ...req, deadline: Date.now() + 3_000 })).rejects.toBeInstanceOf(LlmBusyError)
    expect(create).not.toHaveBeenCalled()
  })
})
