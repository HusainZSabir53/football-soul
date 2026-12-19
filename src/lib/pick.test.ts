import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LlmBusyError, LlmDailyQuotaError, LlmFormatError, type ChatMsg, type Llm } from './llm'
import { pickResult } from './pick'
import type { Kind, Profile } from './profiles'
import type { Shortlist } from './shortlist'
import { TRAITS } from './traits'

const scores = Object.fromEntries(TRAITS.map((t) => [t, 0])) as Profile['scores']
const mk = (kind: Kind, n: number): Profile[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${kind}-${i + 1}`,
    kind,
    name: `${kind} ${i + 1}`,
    bio: `Bio of ${kind} ${i + 1}`,
    scores,
  }))
const list: Shortlist = { player: mk('player', 5), legend: mk('legend', 5), team: mk('team', 5), style: mk('style', 3) }

const history: ChatMsg[] = [
  { role: 'ai', text: 'Win ugly or lose pretty?', choices: ['Win ugly', 'Lose pretty'] },
  { role: 'user', text: 'I just love working hard' },
]
const READ = 'You are a grafter at heart.'

const good = {
  soul: 'The Relentless',
  playerId: 'player-2',
  legendId: 'legend-3',
  teamId: 'team-1',
  styleId: 'style-2',
  why: 'You said you love working hard.',
}

type Step = { args: unknown } | Error

function fakeLlm(steps: Step[]) {
  const calls: Parameters<Llm['callTool']>[0][] = []
  const llm: Llm = {
    async callTool(req) {
      calls.push(req)
      const s = steps.shift()
      if (!s) throw new Error('fake llm ran out of steps')
      if (s instanceof Error) throw s
      return { tool: 'give_result', args: s.args, usage: { input: 100, output: 10 } }
    },
  }
  return { llm, calls }
}

describe('pickResult', () => {
  it('returns a valid pick as is and forces give_result', async () => {
    const { llm, calls } = fakeLlm([{ args: good }])
    const { result, usage } = await pickResult(history, READ, list, llm)
    expect(result).toEqual(good)
    expect(usage).toEqual({ input: 100, output: 10 })
    expect(calls[0].force).toBe('give_result')
    expect(calls[0].messages).toEqual(history)
    expect(calls[0].system).toContain('player-2')
    expect(calls[0].system).toContain(READ)
  })

  it('tells the model to speak to the person as "you" without assuming a gender', async () => {
    const { llm, calls } = fakeLlm([{ args: good }])
    await pickResult(history, READ, list, llm)
    expect(calls[0].system).toContain('directly as "you"')
    expect(calls[0].system).toContain('Never assume their gender')
  })

  it('treats an id from the wrong list as invalid and retries once', async () => {
    const { llm, calls } = fakeLlm([{ args: { ...good, playerId: 'legend-1' } }, { args: good }])
    const { result, usage } = await pickResult(history, READ, list, llm)
    expect(calls).toHaveLength(2)
    expect(result).toEqual(good)
    expect(usage).toEqual({ input: 200, output: 20 })
  })

  it('throws LlmFormatError instead of a TypeError when a list is empty', async () => {
    const bad = { args: { ...good, teamId: 'nope' } }
    const { llm } = fakeLlm([bad, bad])
    await expect(pickResult(history, READ, { ...list, team: [] }, llm)).rejects.toBeInstanceOf(LlmFormatError)
  })

  it('falls back to the first of each list after two invalid calls', async () => {
    const bad = { args: { ...good, teamId: 'nope' } }
    const { llm, calls } = fakeLlm([bad, bad])
    const { result } = await pickResult(history, READ, list, llm)
    expect(calls).toHaveLength(2)
    expect(result).toEqual({
      soul: 'The Wildcard',
      playerId: 'player-1',
      legendId: 'legend-1',
      teamId: 'team-1',
      styleId: 'style-1',
      why: READ,
    })
  })

  it('falls back when the llm throws LlmFormatError twice', async () => {
    const { llm } = fakeLlm([new LlmFormatError(), new LlmFormatError()])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result.soul).toBe('The Wildcard')
    expect(result.why).toBe(READ)
  })

  it('falls back when every model runs out of quota during the pick', async () => {
    const { llm } = fakeLlm([new LlmDailyQuotaError()])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result).toMatchObject({ soul: 'The Wildcard', playerId: 'player-1', why: READ })
  })

  it('cuts a long fallback read to 280 characters', async () => {
    const { llm } = fakeLlm([{ args: null }, { args: null }])
    const { result } = await pickResult(history, 'word '.repeat(100), list, llm)
    expect(result.why.length).toBeLessThanOrEqual(280)
  })

  it('cuts an over-long why at the last sentence end', async () => {
    const first = "You said, 'Honestly I'd stick with my club, loyalty matters to me' and 'Play it safe, steady win'."
    const why = `${first} That's why we picked Bayern Munich, Harry Kane, Alfredo Di Stefano, and set‑piece power – a powerhouse that stays true, a player who keeps it safe, a legend who values loyalty, and a team that never lets you down`
    expect(why.length).toBeGreaterThan(280)
    const { llm } = fakeLlm([{ args: { ...good, why } }])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result.why).toBe(first)
  })

  it('cuts at a word and adds an ellipsis when there is no sentence end', async () => {
    const why = 'you keep going '.repeat(30)
    const { llm } = fakeLlm([{ args: { ...good, why } }])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result.why).toMatch(/\b(you|keep|going)…$/)
    expect(Array.from(result.why).length).toBeLessThanOrEqual(280)
  })

  it('leaves a why under the limit unchanged', async () => {
    const why = 'You love working hard. It shows. Keep going!'
    const { llm } = fakeLlm([{ args: { ...good, why } }])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result.why).toBe(why)
  })

  it('passes LlmBusyError through', async () => {
    const { llm } = fakeLlm([new LlmBusyError()])
    await expect(pickResult(history, READ, list, llm)).rejects.toBeInstanceOf(LlmBusyError)
  })

  it('cuts soul to 40 characters', async () => {
    const { llm } = fakeLlm([{ args: { ...good, soul: 'S'.repeat(60) } }])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result.soul).toBe('S'.repeat(40))
  })

  it('cuts why to 280 characters at a word boundary', async () => {
    const why = 'goal '.repeat(80).trim()
    const { llm } = fakeLlm([{ args: { ...good, why } }])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result.why.length).toBeLessThanOrEqual(280)
    expect(result.why.endsWith('goal…')).toBe(true)
    expect(why.startsWith(result.why.slice(0, -1))).toBe(true)
  })

  it('keeps a why of exactly 280 characters whole', async () => {
    const why = 'a'.repeat(280)
    const { llm } = fakeLlm([{ args: { ...good, why } }])
    const { result } = await pickResult(history, READ, list, llm)
    expect(result.why).toBe(why)
  })

  describe('with a request deadline', () => {
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0) })
    afterEach(() => vi.useRealTimers())
    const slow = (ms: number, inner: Llm): Llm => ({
      callTool: async (req) => { try { return await inner.callTool(req) } finally { vi.setSystemTime(Date.now() + ms) } },
    })

    it('passes the deadline to the call', async () => {
      const { llm, calls } = fakeLlm([{ args: good }])
      await pickResult(history, READ, list, llm, 52_000)
      expect(calls[0].deadline).toBe(52_000)
    })

    it('skips the format retry when time is short and uses the fallback', async () => {
      const { llm, calls } = fakeLlm([{ args: { ...good, playerId: 'nope' } }, { args: good }])
      const { result } = await pickResult(history, READ, list, slow(45_000, llm), 52_000)
      expect(calls).toHaveLength(1)
      expect(result.soul).toBe('The Wildcard')
    })

    it('retries the format error when there is time', async () => {
      const { llm, calls } = fakeLlm([{ args: { ...good, playerId: 'nope' } }, { args: good }])
      const { result } = await pickResult(history, READ, list, slow(10_000, llm), 52_000)
      expect(calls).toHaveLength(2)
      expect(result.soul).toBe('The Relentless')
    })

    it('uses the fallback when the call runs out of time busy', async () => {
      const { llm } = fakeLlm([new LlmBusyError()])
      const { result } = await pickResult(history, READ, list, slow(48_000, llm), 52_000)
      expect(result.soul).toBe('The Wildcard')
    })

    it('still passes busy through when there is time left', async () => {
      const { llm } = fakeLlm([new LlmBusyError()])
      await expect(pickResult(history, READ, list, llm, 52_000)).rejects.toBeInstanceOf(LlmBusyError)
    })
  })
})
