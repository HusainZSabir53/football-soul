import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateProfiles, type Kind, type Profile } from '../src/lib/profiles'
import { TRAITS, type Trait } from '../src/lib/traits'

const KINDS: Kind[] = ['player', 'legend', 'team', 'style']
const EXPECTED: Record<Kind, number> = { player: 100, legend: 40, team: 60, style: 10 }

export function coverage(profiles: Profile[]): { kind: Kind; trait: Trait; hasLow: boolean; hasHigh: boolean }[] {
  return KINDS.flatMap((kind) => {
    const limit = kind === 'style' ? 2 : 3
    const of = profiles.filter((p) => p.kind === kind)
    return TRAITS.map((trait) => ({
      kind,
      trait,
      hasLow: of.some((p) => p.scores[trait] <= -limit),
      hasHigh: of.some((p) => p.scores[trait] >= limit),
    }))
  })
}

function main() {
  const profiles = validateProfiles(
    JSON.parse(readFileSync(join(process.cwd(), 'src/data/profiles.json'), 'utf8')),
  )
  let bad = false
  for (const kind of KINDS) {
    const n = profiles.filter((p) => p.kind === kind).length
    console.log(`${kind}: ${n} (expected ${EXPECTED[kind]})`)
    if (n !== EXPECTED[kind]) bad = true
  }
  for (const r of coverage(profiles)) {
    if (!r.hasLow || !r.hasHigh) {
      console.log(`GAP ${r.kind} ${r.trait}: ${r.hasLow ? '' : 'no low '}${r.hasHigh ? '' : 'no high'}`.trimEnd())
      bad = true
    }
  }
  console.log(bad ? 'FAIL' : 'OK: counts match, no coverage gaps')
  process.exit(bad ? 1 : 0)
}

if (process.argv[1]?.endsWith('check-profiles.ts')) main()
