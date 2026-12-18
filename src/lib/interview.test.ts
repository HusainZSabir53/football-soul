import { describe, expect, it } from 'vitest'
import { LlmFormatError, type ChatMsg, type Llm } from './llm'
import { MAX_AI_MESSAGES, MIN_ANSWERS, nextTurn } from './interview'
import { TRAITS } from './traits'

type Reply = { tool: string; args: unknown; usage?: { input: number; output: number } }

function fakeLlm(replies: Reply[]) {
  const calls: Parameters<Llm['callTool']>[0][] = []
  const llm: Llm = {
    async callTool(req) {
      calls.push(req)
      const r = replies.shift()
      if (!r) throw new Error('fake llm ran out of replies')
      return { tool: r.tool, args: r.args, usage: r.usage ?? { input: 10, output: 5 } }
    },
  }
  return { llm, calls }
}

const ask = (choices: string[]): Reply => ({
  tool: 'ask_question',
  args: { text: 'Pick one?', choices, trait: 'heart_head' },
})

const scoresReply = (scores: Record<string, number>, read = 'You play with heart.'): Reply => ({
  tool: 'give_scores',
  args: { scores, read },
})

const allScores = (n: number) => Object.fromEntries(TRAITS.map((t) => [t, n]))

const history = (aiCount: number): ChatMsg[] =>
  Array.from({ length: aiCount }, (_, i) => [
    { role: 'ai' as const, text: `Q${i}`, choices: ['A', 'B'] },
    { role: 'user' as const, text: `A${i}` },
  ]).flat()

describe('nextTurn', () => {
  it('returns an ask turn with the model choices', async () => {
    const { llm } = fakeLlm([ask(['Yes', 'No', 'Maybe'])])
    const { turn } = await nextTurn([], llm)
    expect(turn).toEqual({ kind: 'ask', text: 'Pick one?', choices: ['Yes', 'No', 'Maybe'], trait: 'heart_head' })
  })

  it.each([[1], [5]])('retries once when there are %i choices', async (n) => {
    const bad = ask(Array.from({ length: n }, (_, i) => `C${i}`))
    const { llm, calls } = fakeLlm([bad, ask(['One', 'Two'])])
    const { turn } = await nextTurn([], llm)
    expect(calls).toHaveLength(2)
    expect(turn).toEqual({ kind: 'ask', text: 'Pick one?', choices: ['One', 'Two'], trait: 'heart_head' })
  })

  it.each([
    ['question text', { text: 'x'.repeat(501), choices: ['A', 'B'], trait: 'heart_head' }],
    ['a choice', { text: 'Pick one?', choices: ['A', 'x'.repeat(501)], trait: 'heart_head' }],
  ])('retries when %s is over the 500-character history limit', async (_n, args) => {
    const { llm, calls } = fakeLlm([{ tool: 'ask_question', args }, ask(['One', 'Two'])])
    const { turn } = await nextTurn([], llm)
    expect(calls).toHaveLength(2)
    expect(turn).toEqual({ kind: 'ask', text: 'Pick one?', choices: ['One', 'Two'], trait: 'heart_head' })
  })

  it('accepts a question of exactly 500 characters', async () => {
    const text = 'x'.repeat(500)
    const { llm } = fakeLlm([{ tool: 'ask_question', args: { text, choices: ['A', 'B'], trait: 'heart_head' } }])
    expect((await nextTurn([], llm)).turn).toEqual({ kind: 'ask', text, choices: ['A', 'B'], trait: 'heart_head' })
  })

  it.each([['missing', undefined], ['invalid', 'speed'], ['not a string', 7]])(
    'retries when the trait is %s',
    async (_n, trait) => {
      const bad = { tool: 'ask_question', args: { text: 'Pick one?', choices: ['A', 'B'], trait } }
      const { llm, calls } = fakeLlm([bad, ask(['One', 'Two'])])
      const { turn } = await nextTurn([], llm)
      expect(calls).toHaveLength(2)
      expect(turn.kind).toBe('ask')
    },
  )

  it('throws LlmFormatError when the trait stays missing', async () => {
    const bad = { tool: 'ask_question', args: { text: 'Pick one?', choices: ['A', 'B'] } }
    const { llm } = fakeLlm([bad, bad])
    await expect(nextTurn([], llm)).rejects.toBeInstanceOf(LlmFormatError)
  })

  it('throws LlmFormatError after two invalid results', async () => {
    const { llm, calls } = fakeLlm([ask(['Only']), { tool: 'ask_question', args: 'nonsense' }])
    await expect(nextTurn([], llm)).rejects.toBeInstanceOf(LlmFormatError)
    expect(calls).toHaveLength(2)
  })

  it('retries when the llm itself throws LlmFormatError', async () => {
    let n = 0
    const llm: Llm = {
      async callTool() {
        if (n++ === 0) throw new LlmFormatError('no tool call')
        return { ...ask(['A', 'B']), usage: { input: 1, output: 1 } }
      },
    }
    const { turn } = await nextTurn([], llm)
    expect(turn.kind).toBe('ask')
    expect(n).toBe(2)
  })

  it('clamps and rounds scores', async () => {
    const { llm } = fakeLlm([scoresReply({ ...allScores(0), talent_grind: 7, heart_head: -2.6, risk_control: -0.2 })])
    const { turn } = await nextTurn(history(3), llm)
    if (turn.kind !== 'scores') throw new Error('expected scores')
    expect(turn.scores.talent_grind).toBe(5)
    expect(turn.scores.heart_head).toBe(-3)
    expect(Object.is(turn.scores.risk_control, 0)).toBe(true)
    expect(turn.read).toBe('You play with heart.')
  })

  it('treats a missing trait as invalid and retries', async () => {
    const missing: Record<string, number> = allScores(1)
    delete missing.heart_head
    const { llm, calls } = fakeLlm([scoresReply(missing), scoresReply(allScores(2))])
    const { turn } = await nextTurn(history(3), llm)
    expect(calls).toHaveLength(2)
    if (turn.kind !== 'scores') throw new Error('expected scores')
    expect(turn.scores.heart_head).toBe(2)
  })

  it('forces give_scores once the history has 12 ai messages', async () => {
    const { llm, calls } = fakeLlm([scoresReply(allScores(1))])
    await nextTurn(history(MAX_AI_MESSAGES), llm)
    expect(calls[0].force).toBe('give_scores')
  })

  it('forces ask_question until the fan has given 8 answers', async () => {
    const { llm, calls } = fakeLlm([ask(['A', 'B']), ask(['A', 'B'])])
    await nextTurn([], llm)
    await nextTurn(history(MIN_ANSWERS - 1), llm)
    expect(calls.map((c) => c.force)).toEqual(['ask_question', 'ask_question'])
  })

  it.each([[MIN_ANSWERS], [11]])('lets the model choose with %i answers', async (n) => {
    const { llm, calls } = fakeLlm([ask(['A', 'B'])])
    await nextTurn(history(n), llm)
    expect(calls[0].force).toBeUndefined()
  })

  it('rejects ask_question when give_scores was forced', async () => {
    const { llm } = fakeLlm([ask(['A', 'B']), scoresReply(allScores(1))])
    const { turn } = await nextTurn(history(12), llm)
    expect(turn.kind).toBe('scores')
  })

  it('sums usage over both attempts', async () => {
    const { llm } = fakeLlm([
      { ...ask(['Only']), usage: { input: 100, output: 20 } },
      { ...ask(['A', 'B']), usage: { input: 110, output: 30 } },
    ])
    const { usage } = await nextTurn([], llm)
    expect(usage).toEqual({ input: 210, output: 50 })
  })

  it('recaps the earlier questions in the system prompt', async () => {
    const { llm, calls } = fakeLlm([ask(['A', 'B'])])
    await nextTurn(history(2), llm)
    expect(calls[0].system).toContain('1. [unknown] Q0\n2. [unknown] Q1')
    expect(calls[0].system).toContain('Never ask about the same idea twice')
  })

  it('recaps traits, per-trait counts and the traits not asked yet', async () => {
    const tagged = history(3).map((m, i) =>
      m.role === 'ai' ? { ...m, trait: (['attack_defence', 'attack_defence', 'heart_head'] as const)[i / 2] } : m,
    )
    const { llm, calls } = fakeLlm([ask(['A', 'B'])])
    await nextTurn(tagged, llm)
    const s = calls[0].system
    expect(s).toContain('1. [attack_defence] Q0\n2. [attack_defence] Q1\n3. [heart_head] Q2')
    expect(s).toContain('attack_defence 2, loyalty_ambition 0, star_system 0, risk_control 0, heart_head 1')
    expect(s).toContain('Traits not asked yet: talent_grind, flair_discipline, loyalty_ambition, star_system, risk_control, underdog_winner.')
    expect(s).toContain('Your next question must target a trait you have not asked yet.')
    expect(s).toContain('never ask any trait more than twice')
  })

  it('says none are left once every trait has been asked', async () => {
    const all = TRAITS.flatMap((t) => [
      { role: 'ai' as const, text: `Q ${t}`, trait: t },
      { role: 'user' as const, text: 'A' },
    ])
    const { llm, calls } = fakeLlm([ask(['A', 'B'])])
    await nextTurn(all, llm)
    expect(calls[0].system).toContain('Traits not asked yet: none.')
  })

  it('has no recap on the first turn', async () => {
    const { llm, calls } = fakeLlm([ask(['A', 'B'])])
    await nextTurn([], llm)
    expect(calls[0].system).not.toContain('already asked')
  })

  it('passes the system prompt, tools and history to the llm', async () => {
    const { llm, calls } = fakeLlm([ask(['A', 'B'])])
    const h = history(1)
    await nextTurn(h, llm)
    expect(calls[0].messages).toEqual(h)
    expect(calls[0].tools.map((t) => t.name).sort()).toEqual(['ask_question', 'give_scores'])
    expect(calls[0].system).toContain('give_scores')
  })
})
