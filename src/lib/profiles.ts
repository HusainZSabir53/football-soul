import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TRAITS, type TraitScores } from './traits'

export type Kind = 'player' | 'legend' | 'team' | 'style'

export interface Profile {
  id: string
  kind: Kind
  name: string
  bio: string
  club?: string
  league?: string
  women?: boolean
  scores: TraitScores
  follow?: { facts: [string, string, string]; classicMatch: string }
}

const KINDS: readonly string[] = ['player', 'legend', 'team', 'style']

type Obj = Record<string, unknown>

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown) => typeof v === 'string' && v.trim() !== ''

function fail(id: string, field: string, why: string): never {
  throw new Error(`Profile "${id}": ${field} ${why}`)
}

function checkText(p: Obj, id: string, field: string) {
  if (!isText(p[field])) fail(id, field, 'must be a non-empty string')
}

function checkScores(scores: unknown, id: string) {
  if (!isObj(scores)) fail(id, 'scores', 'must be an object')
  for (const trait of TRAITS) {
    const v = scores[trait]
    if (v === undefined) fail(id, `scores.${trait}`, 'is missing')
    if (!Number.isInteger(v) || (v as number) < -5 || (v as number) > 5)
      fail(id, `scores.${trait}`, `must be an integer from -5 to 5, got ${String(v)}`)
  }
}

function checkFollow(follow: unknown, id: string) {
  if (!isObj(follow)) fail(id, 'follow', 'must be an object')
  const { facts } = follow
  if (!Array.isArray(facts) || facts.length !== 3 || !facts.every(isText))
    fail(id, 'follow.facts', 'must be exactly 3 non-empty strings')
  if (!isText(follow.classicMatch)) fail(id, 'follow.classicMatch', 'must be a non-empty string')
}

export function validateProfiles(data: unknown): Profile[] {
  if (!Array.isArray(data)) throw new Error('Profiles must be an array')
  const seen = new Set<string>()
  return data.map((item, i) => {
    if (!isObj(item)) throw new Error(`Profile at index ${i} must be an object`)
    const id = isText(item.id) ? (item.id as string) : `#${i}`
    if (!isText(item.id)) fail(id, 'id', 'must be a non-empty string')
    if (seen.has(id)) fail(id, 'id', 'is duplicated')
    seen.add(id)
    if (typeof item.kind !== 'string' || !KINDS.includes(item.kind))
      fail(id, 'kind', `must be one of ${KINDS.join(', ')}, got ${String(item.kind)}`)
    checkText(item, id, 'name')
    checkText(item, id, 'bio')
    if (item.kind === 'player') {
      checkText(item, id, 'club')
      checkText(item, id, 'league')
    }
    checkScores(item.scores, id)
    if (item.kind === 'team' || item.follow !== undefined) checkFollow(item.follow, id)
    return item as unknown as Profile
  })
}

let cached: Profile[] | undefined

export function loadProfiles(): Profile[] {
  cached ??= validateProfiles(
    JSON.parse(readFileSync(join(process.cwd(), 'src/data/profiles.json'), 'utf8')),
  )
  return cached
}
