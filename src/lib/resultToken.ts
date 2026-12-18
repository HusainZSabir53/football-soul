import { createHmac, timingSafeEqual } from 'node:crypto'

export interface SoulResult {
  soul: string
  playerId: string
  legendId: string
  teamId: string
  styleId: string
  why: string
}

const FIELDS = ['soul', 'playerId', 'legendId', 'teamId', 'styleId', 'why'] as const

const TOKEN_SHAPE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/

const mac = (payload: string, secret: string) =>
  createHmac('sha256', secret).update(payload).digest()

export function signResult(r: SoulResult, secret: string): string {
  // Code points, the same unit pick.ts cuts in, so an emoji can't push a cut why over the limit.
  if ([...r.soul].length > 40) throw new Error('soul is over 40 characters')
  if ([...r.why].length > 280) throw new Error('why is over 280 characters')
  const payload = Buffer.from(JSON.stringify(r)).toString('base64url')
  return `${payload}.${mac(payload, secret).toString('base64url')}`
}

export function verifyResult(token: string, secret: string): SoulResult | null {
  if (!TOKEN_SHAPE.test(token)) return null
  const [payload, sig] = token.split('.')
  const given = Buffer.from(sig, 'base64url')
  const expected = mac(payload, secret)
  if (given.toString('base64url') !== sig) return null
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!FIELDS.every((f) => typeof data?.[f] === 'string')) return null
    return Object.fromEntries(FIELDS.map((f) => [f, data[f]])) as unknown as SoulResult
  } catch {
    return null
  }
}
