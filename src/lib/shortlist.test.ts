import { describe, expect, it } from 'vitest'
import { TRAITS, type TraitScores } from './traits'
import type { Kind, Profile } from './profiles'
import { SHORTLIST_SIZES, shortlist } from './shortlist'

const scores = (n: number): TraitScores =>
  Object.fromEntries(TRAITS.map((t) => [t, n])) as TraitScores

const make = (id: string, kind: Kind, n: number): Profile => ({
  id,
  kind,
  name: id,
  bio: 'bio',
  scores: scores(n),
})

describe('shortlist', () => {
  it('keeps the 5 closest of 7 players, closest first', () => {
    const players = [5, -5, 1, 3, -1, 0, 2].map((n, i) => make(`p${i}`, 'player', n))
    const result = shortlist(scores(0), players).player
    expect(result.map((p) => p.id)).toEqual(['p5', 'p2', 'p4', 'p6', 'p3'])
  })

  it('puts an identical profile first', () => {
    const person: TraitScores = { ...scores(0), heart_head: 3, risk_control: -2 }
    const twin = { ...make('twin', 'legend', 0), scores: person }
    const result = shortlist(person, [make('a', 'legend', 1), make('b', 'legend', -1), twin])
    expect(result.legend[0].id).toBe('twin')
  })

  it('orders ties by id ascending, whatever the input order', () => {
    const a = make('a', 'team', 1)
    const b = make('b', 'team', -1)
    const c = make('c', 'team', 1)
    expect(shortlist(scores(0), [c, b, a]).team.map((p) => p.id)).toEqual(['a', 'b', 'c'])
    expect(shortlist(scores(0), [a, b, c])).toEqual(shortlist(scores(0), [c, a, b]))
  })

  it('returns fewer entries when fewer exist, without padding', () => {
    const styles = [make('s1', 'style', 1), make('s2', 'style', 2)]
    expect(shortlist(scores(0), styles).style).toHaveLength(2)
  })

  it('never mixes kinds', () => {
    const profiles = [
      make('p', 'player', 0),
      make('l', 'legend', 0),
      make('t', 'team', 0),
      make('s', 'style', 0),
    ]
    const result = shortlist(scores(0), profiles)
    for (const kind of ['player', 'legend', 'team', 'style'] as const)
      expect(result[kind].every((p) => p.kind === kind)).toBe(true)
    expect(result.player.map((p) => p.id)).toEqual(['p'])
  })

  it('caps each kind at its size', () => {
    const many = (kind: Kind) => Array.from({ length: 9 }, (_, i) => make(`${kind}${i}`, kind, i))
    const result = shortlist(scores(0), (['player', 'legend', 'team', 'style'] as const).flatMap(many))
    expect(Object.fromEntries(Object.entries(result).map(([k, v]) => [k, v.length]))).toEqual(
      SHORTLIST_SIZES,
    )
  })
})
