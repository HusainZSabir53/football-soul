import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { signResult, verifyResult, type SoulResult } from './resultToken'

const SECRET = 'test-secret'
const result: SoulResult = {
  soul: 'The Joyful Rebel',
  playerId: 'player-a',
  legendId: 'legend-a',
  teamId: 'team-a',
  styleId: 'style-a',
  why: 'You play with your heart and love a bit of chaos.',
}

describe('signResult / verifyResult', () => {
  it('round-trips to an equal object', () => {
    expect(verifyResult(signResult(result, SECRET), SECRET)).toEqual(result)
  })

  it('rejects a token with any payload character changed', () => {
    const token = signResult(result, SECRET)
    const [payload, sig] = token.split('.')
    for (let i = 0; i < payload.length; i++) {
      const swapped = payload[i] === 'A' ? 'B' : 'A'
      const forged = `${payload.slice(0, i)}${swapped}${payload.slice(i + 1)}.${sig}`
      expect(verifyResult(forged, SECRET)).toBeNull()
    }
  })

  it('rejects the wrong secret', () => {
    expect(verifyResult(signResult(result, SECRET), 'other-secret')).toBeNull()
  })

  it.each(['abc', '', '.', 'a.b.c', '!!!.???'])('returns null for garbage %j', (token) => {
    expect(verifyResult(token, SECRET)).toBeNull()
  })

  it('throws for a soul over 40 characters', () => {
    expect(() => signResult({ ...result, soul: 'x'.repeat(41) }, SECRET)).toThrow()
    expect(() => signResult({ ...result, soul: 'x'.repeat(40) }, SECRET)).not.toThrow()
  })

  it('throws for a why over 280 characters', () => {
    expect(() => signResult({ ...result, why: 'x'.repeat(281) }, SECRET)).toThrow()
    expect(() => signResult({ ...result, why: 'x'.repeat(280) }, SECRET)).not.toThrow()
  })

  it('makes a URL-safe token', () => {
    const token = signResult({ ...result, why: 'Café ⚽ — naïve ~~~ ???' }, SECRET)
    expect(token).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/)
  })

  it('rejects a validly signed payload with the wrong shape', () => {
    const payload = Buffer.from(JSON.stringify({ soul: 'x' })).toString('base64url')
    const sig = createHmac('sha256', SECRET).update(payload).digest('base64url')
    expect(verifyResult(`${payload}.${sig}`, SECRET)).toBeNull()
  })
})
