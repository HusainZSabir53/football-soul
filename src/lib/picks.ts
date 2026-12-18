import type { Profile } from './profiles'
import type { SoulResult } from './resultToken'

export interface Picks {
  player: Profile
  legend: Profile
  team: Profile & { follow: NonNullable<Profile['follow']> }
  style: Profile
}

// A profile removed after the link was made gives null.
export function findPicks(result: SoulResult, profiles: Profile[]): Picks | null {
  const get = (id: string, kind: Profile['kind']) => profiles.find((p) => p.id === id && p.kind === kind)
  const player = get(result.playerId, 'player')
  const legend = get(result.legendId, 'legend')
  const team = get(result.teamId, 'team')
  const style = get(result.styleId, 'style')
  if (!player || !legend || !team?.follow || !style) return null
  return { player, legend, team: { ...team, follow: team.follow }, style }
}

export const kitNumber = (soul: string) => ([...soul].reduce((n, c) => n + c.charCodeAt(0), 0) % 99) + 1

// Tall enough that a Q or J tail clears the caps of the next line.
export const LINE_HEIGHT = 0.95

const MAX_LINE_CHARS = 12

// Em width of a word in the display face: W and M are much wider than the rest.
const emWidth = (text: string) => [...text].reduce((n, c) => n + (/[WM]/i.test(c) ? 0.8 : 0.5), 0)

// Fills each line up to MAX_LINE_CHARS; a hyphen token ("Show-") joins the next without a space.
function pack(tokens: string[]) {
  const lines: string[] = []
  for (const t of tokens) {
    const last = lines.at(-1)
    const joined = last === undefined ? t : last + (last.endsWith('-') ? '' : ' ') + t
    if (last !== undefined && joined.length <= MAX_LINE_CHARS) lines[lines.length - 1] = joined
    else lines.push(t)
  }
  return lines
}

// "The Show-Stopper" -> The / Show- / Stopper, each with a font size that fits `width` px.
// Souls of 5+ words are packed into lines of about 12 characters instead of one word per line.
// With `maxHeight`, all sizes shrink together until the lines (LINE_HEIGHT) fit.
export function soulLines(soul: string, width: number, cap = 1, maxHeight = Infinity): { text: string; size: number }[] {
  const tokens = soul.trim().split(/\s+/).flatMap((w) => w.match(/[^-]+-?/g) ?? [w])
  const words = soul.trim().split(/\s+/).length >= 5 ? pack(tokens) : tokens
  const lines = words.map((text, i) => {
    const small = i === 0 && words.length > 1 && /^the$/i.test(text)
    const max = (small ? 42 : i === words.length - 1 ? 90 : 66) * cap
    return { text, size: Math.min(max, Math.floor(width / emWidth(text))) }
  })
  const scale = Math.min(1, maxHeight / (lines.reduce((h, l) => h + l.size, 0) * LINE_HEIGHT))
  return lines.map((l) => ({ ...l, size: Math.floor(l.size * scale) }))
}

// Biggest font size (up to `max`) at which the longest word of `name` still fits `width` px.
export const fitName = (name: string, width: number, max: number) =>
  Math.min(max, Math.floor(width / (Math.max(...name.split(/\s+/).map((w) => w.length)) * 0.5)))
