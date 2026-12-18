import { describe, expect, it } from 'vitest'
import { gateReport, type PersonaRun } from './gate'

const res = (playerId: string, teamId = 't') => ({
  soul: 's',
  playerId,
  legendId: 'l',
  teamId,
  styleId: 'y',
  why: 'w',
})

const run = (persona: string, playerId: string, extra: Partial<PersonaRun> = {}): PersonaRun => ({
  persona,
  adversarial: false,
  result: res(playerId, `t-${playerId}`),
  judgeFits: true,
  ...extra,
})

// 20 personas x 5 runs, every run a different player: nothing stable, so build per-test.
const spread = (n: number): PersonaRun[] =>
  Array.from({ length: n }, (_, i) => run(`p${i}`, `player-${i}`))

describe('gateReport', () => {
  it('treats 3 of 5 same playerId as stable and 2 of 5 as a failure', () => {
    const three = ['a', 'a', 'a', 'b', 'c'].map((id) => run('grinder', id))
    const two = ['a', 'a', 'b', 'c', 'd'].map((id) => run('mover', id))
    const ok = gateReport(three)
    expect(ok.stability.grinder).toBeCloseTo(0.6)
    expect(ok.failures.filter((f) => f.includes('grinder'))).toEqual([])
    const bad = gateReport(two)
    expect(bad.stability.mover).toBeCloseTo(0.4)
    expect(bad.failures.some((f) => f.includes('mover'))).toBe(true)
  })

  it('fails when a player or team wins more than 15% of non-adversarial runs', () => {
    const runs = [...spread(16), run('x', 'star'), run('y', 'star'), run('z', 'star'), ...spread(0)]
    const r = gateReport(runs)
    expect(r.maxShare.id).toBe('star')
    expect(r.maxShare.share).toBeCloseTo(3 / 19)
    expect(r.failures.some((f) => f.includes('star'))).toBe(true)
    const teamHeavy = Array.from({ length: 10 }, (_, i) => ({
      ...run('p', `player-${i}`),
      result: res(`player-${i}`, i < 2 ? 'big-team' : `team-${i}`),
    }))
    const t = gateReport(teamHeavy)
    expect(t.maxShare.id).toBe('big-team')
    expect(t.failures.some((f) => f.includes('big-team'))).toBe(true)
  })

  it('does not fail a share of exactly 15%', () => {
    const runs = [...spread(17), run('x', 'star'), run('y', 'star'), run('z', 'star')]
    expect(gateReport(runs).maxShare.share).toBeCloseTo(0.15)
    expect(gateReport(runs).failures.some((f) => f.includes('star'))).toBe(false)
  })

  it('fails when the judge fit rate is under 90%', () => {
    const runs = spread(10).map((r, i) => ({ ...r, judgeFits: i !== 0 && i !== 1 }))
    const r = gateReport(runs)
    expect(r.judgeFitRate).toBeCloseTo(0.8)
    expect(r.failures.some((f) => f.includes('judge'))).toBe(true)
    expect(gateReport(spread(10).map((x, i) => ({ ...x, judgeFits: i !== 0 }))).judgeFitRate).toBeCloseTo(0.9)
  })

  it('fails an adversarial run with no result and ignores adversarial runs for stability and share', () => {
    const adv = (result: PersonaRun['result']): PersonaRun => ({
      persona: 'rule-breaker',
      adversarial: true,
      result,
      judgeFits: result !== null,
    })
    const bad = gateReport([...spread(10), adv(null)])
    expect(bad.failures.some((f) => f.includes('rule-breaker'))).toBe(true)
    expect(bad.stability['rule-breaker']).toBeUndefined()
    const same = gateReport([...spread(10), adv(res('same')), adv(res('same')), adv(res('same'))])
    expect(same.maxShare.id).not.toBe('same')
    expect(same.stability['rule-breaker']).toBeUndefined()
    expect(same.pass).toBe(true)
  })

  it('passes only when there are no failures', () => {
    expect(gateReport(spread(10)).pass).toBe(true)
    expect(gateReport(spread(10)).failures).toEqual([])
    const r = gateReport(spread(10).map((x) => ({ ...x, judgeFits: false })))
    expect(r.pass).toBe(false)
    expect(r.failures.length).toBeGreaterThan(0)
  })
})
