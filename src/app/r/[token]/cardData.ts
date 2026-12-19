import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { resultSecret } from '@/lib/env'
import { findPicks } from '@/lib/picks'
import { loadProfiles } from '@/lib/profiles'
import { verifyResult } from '@/lib/resultToken'

const font = (file: string) => readFile(join(process.cwd(), 'assets/fonts', file))

// A token always draws the same card, so the CDN can keep it instead of rendering every fetch.
export const IMMUTABLE = { 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' }

export async function cardData(token: string) {
  const secret = resultSecret()
  const result = secret ? verifyResult(token, secret) : null
  const picks = result && findPicks(result, loadProfiles())
  if (!result || !picks) return null
  const [display, mono, barlow, condensed] = await Promise.all([
    font('BigShouldersDisplay-Black.ttf'),
    font('DMMono-Medium.ttf'),
    font('Barlow-Medium.ttf'),
    font('BarlowCondensed-Bold.ttf'),
  ])
  const cells: [string, string][] = [
    ['PLAYER', picks.player.name],
    ['TEAM', picks.team.name],
    ['LEGEND TWIN', picks.legend.name],
    ['STYLE', picks.style.name],
  ]
  return {
    result,
    cells,
    fonts: [
      { name: 'Big Shoulders', data: display, style: 'normal' as const, weight: 900 as const },
      { name: 'DM Mono', data: mono, style: 'normal' as const, weight: 500 as const },
      { name: 'Barlow', data: barlow, style: 'normal' as const, weight: 500 as const },
      { name: 'Barlow Condensed', data: condensed, style: 'normal' as const, weight: 700 as const },
    ],
  }
}
