import type { Kind, Profile } from './profiles'
import { TRAITS, type TraitScores } from './traits'

export type Shortlist = Record<Kind, Profile[]>

export const SHORTLIST_SIZES: Record<Kind, number> = { player: 5, legend: 5, team: 5, style: 3 }

const distance = (a: TraitScores, b: TraitScores) =>
  Math.sqrt(TRAITS.reduce((sum, t) => sum + (a[t] - b[t]) ** 2, 0))

export function shortlist(person: TraitScores, profiles: Profile[]): Shortlist {
  const result: Shortlist = { player: [], legend: [], team: [], style: [] }
  for (const kind of Object.keys(result) as Kind[]) {
    result[kind] = profiles
      .filter((p) => p.kind === kind)
      .map((p) => ({ p, d: distance(person, p.scores) }))
      .sort((x, y) => x.d - y.d || (x.p.id < y.p.id ? -1 : x.p.id > y.p.id ? 1 : 0))
      .slice(0, SHORTLIST_SIZES[kind])
      .map((x) => x.p)
  }
  return result
}
