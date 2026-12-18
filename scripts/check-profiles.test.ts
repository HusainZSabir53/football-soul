import { describe, expect, it } from 'vitest'
import sample from '../src/lib/__fixtures__/profiles.sample.json'
import { validateProfiles } from '../src/lib/profiles'
import { coverage } from './check-profiles'

const row = (rows: ReturnType<typeof coverage>, kind: string, trait: string) =>
  rows.find((r) => r.kind === kind && r.trait === trait)

describe('coverage', () => {
  const profiles = validateProfiles(sample)

  it('reports hasLow false when no player is <= -3 on loyalty_ambition', () => {
    const rows = coverage(profiles)
    expect(row(rows, 'player', 'loyalty_ambition')).toEqual({
      kind: 'player', trait: 'loyalty_ambition', hasLow: true, hasHigh: true,
    })
    const noLow = profiles.map((p) =>
      p.kind === 'player' ? { ...p, scores: { ...p.scores, loyalty_ambition: Math.max(p.scores.loyalty_ambition, -2) } } : p,
    )
    expect(row(coverage(noLow), 'player', 'loyalty_ambition')).toMatchObject({ hasLow: false, hasHigh: true })
  })

  it('uses +-2 for styles and +-3 for the rest', () => {
    const rows = coverage(profiles)
    expect(rows).toHaveLength(32)
    const style = profiles.find((p) => p.kind === 'style')!
    const s = (v: number) => ({ ...style, scores: { ...style.scores, talent_grind: v } })
    expect(row(coverage([s(-2)]), 'style', 'talent_grind')).toMatchObject({ hasLow: true, hasHigh: false })
    const player = profiles.find((p) => p.kind === 'player')!
    const pl = { ...player, scores: { ...player.scores, talent_grind: -2 } }
    expect(row(coverage([pl]), 'player', 'talent_grind')).toMatchObject({ hasLow: false })
  })
})
