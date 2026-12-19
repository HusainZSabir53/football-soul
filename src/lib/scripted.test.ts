import { describe, expect, it } from 'vitest'
import type { ChatMsg } from './llm'
import type { Kind, Profile } from './profiles'
import { SCRIPT, scriptedStep } from './scripted'
import { TRAITS, type TraitScores } from './traits'

const flat = Object.fromEntries(TRAITS.map((t) => [t, 0])) as TraitScores
const mk = (kind: Kind, n: number): Profile[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${kind}-${i}`, kind, name: `${kind} ${i}`, bio: 'bio', scores: { ...flat, talent_grind: i % 2 ? 5 : -5 } }))
const profiles = [...mk('player', 6), ...mk('legend', 6), ...mk('team', 6), ...mk('style', 4)]

const answerAll = (pick: (choices: [string, number][]) => string, upTo = SCRIPT.length): ChatMsg[] =>
  SCRIPT.slice(0, upTo).flatMap((q, i) => [
    { role: 'ai' as const, text: (i === 0 ? 'Right, quick-fire round. Just tap an answer! ' : '') + q.text, trait: q.trait },
    { role: 'user' as const, text: pick(q.choices) },
  ])

describe('scriptedStep', () => {
  it('opens with the intro and the first question', () => {
    const step = scriptedStep([], profiles)
    expect(step.kind).toBe('ask')
    if (step.kind !== 'ask') return
    expect(step.turn.text).toBe('Right, quick-fire round. Just tap an answer! ' + SCRIPT[0].text)
    expect(step.turn.choices).toEqual(['Trust my gut', 'The drilled one', 'Bit of both'])
  })

  it('asks the next question it has not asked, without the intro', () => {
    const step = scriptedStep(answerAll((c) => c[0][0], 2), profiles)
    expect(step.kind === 'ask' && step.turn.text).toBe(SCRIPT[2].text)
  })

  it('skips traits the AI already asked about before its quota ran out', () => {
    const h: ChatMsg[] = [{ role: 'ai', text: 'An AI question', trait: 'talent_grind' }, { role: 'user', text: 'Grind' }]
    const step = scriptedStep(h, profiles)
    expect(step.kind === 'ask' && step.turn.trait).toBe('flair_discipline')
  })

  it('scores the tapped answers into the soul, picks and quote', () => {
    const step = scriptedStep(answerAll((c) => c[1][0]), profiles)
    expect(step.kind).toBe('result')
    if (step.kind !== 'result') return
    expect(step.result.soul).toBe('The Relentless Professional')
    expect(step.result.playerId).toBe('player-1')
    expect(step.result.why).toMatch(/^You said 'The drilled one' and 'Simple pass'\. That's why we picked team 1, player 1, legend 1 and style 1\.$/)
  })

  it('treats typed answers as neutral and still finishes', () => {
    const step = scriptedStep(answerAll(() => 'no idea mate'), profiles)
    expect(step.kind === 'result' && step.result.soul).toBe('The Wildcard')
    expect(step.kind === 'result' && step.result.why).toMatch(/^That's why we picked/)
  })
})
