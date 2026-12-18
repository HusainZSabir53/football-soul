import { describe, expect, it } from 'vitest'
import sample from './__fixtures__/profiles.sample.json'
import { loadProfiles, validateProfiles } from './profiles'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fresh = () => structuredClone(sample) as Record<string, any>[]

describe('validateProfiles', () => {
  it('accepts the sample and returns 8 profiles', () => {
    expect(validateProfiles(sample)).toHaveLength(8)
  })

  it('rejects a score of 6, naming the id', () => {
    const data = fresh()
    data[0].scores.talent_grind = 6
    expect(() => validateProfiles(data)).toThrow(/player-a/)
  })

  it('rejects a non-integer score, naming the id', () => {
    const data = fresh()
    data[2].scores.heart_head = 2.5
    expect(() => validateProfiles(data)).toThrow(/legend-a/)
  })

  it('rejects a missing trait', () => {
    const data = fresh()
    delete data[6].scores.risk_control
    expect(() => validateProfiles(data)).toThrow(/style-a.*risk_control/)
  })

  it('rejects a duplicate id', () => {
    const data = fresh()
    data[1].id = 'player-a'
    expect(() => validateProfiles(data)).toThrow(/player-a/)
  })

  it('rejects a player without club or league', () => {
    const noClub = fresh()
    delete noClub[0].club
    expect(() => validateProfiles(noClub)).toThrow(/player-a.*club/)
    const noLeague = fresh()
    delete noLeague[1].league
    expect(() => validateProfiles(noLeague)).toThrow(/player-b.*league/)
  })

  it('rejects a team without follow', () => {
    const data = fresh()
    delete data[4].follow
    expect(() => validateProfiles(data)).toThrow(/team-a.*follow/)
  })

  it('rejects follow.facts that is not exactly 3 items', () => {
    const data = fresh()
    data[5].follow.facts = ['one', 'two']
    expect(() => validateProfiles(data)).toThrow(/team-b.*facts/)
  })

  it('rejects an unknown kind', () => {
    const data = fresh()
    data[3].kind = 'manager'
    expect(() => validateProfiles(data)).toThrow(/legend-b.*kind/)
  })
})

it('loads the real profile file: 100 players, 40 legends, 60 teams, 10 styles', () => {
  const count = (kind: string) => loadProfiles().filter((p) => p.kind === kind).length
  expect([count('player'), count('legend'), count('team'), count('style')]).toEqual([100, 40, 60, 10])
})
