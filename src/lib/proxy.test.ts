import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { signResult } from '@/lib/resultToken'
import { proxy } from '@/proxy'

const result = { soul: 'The Joyful Rebel', playerId: 'player-a', legendId: 'legend-a', teamId: 'team-a', styleId: 'style-a', why: 'Because.' }
const run = (token: string) => proxy(new NextRequest(`http://localhost/r/${token}`))

describe('proxy', () => {
  beforeEach(() => vi.stubEnv('RESULT_SECRET', 'scratch-secret'))
  afterEach(() => vi.unstubAllEnvs())

  it('lets a valid token through untouched', () => {
    const res = run(signResult(result, 'scratch-secret'))
    expect(res.status).toBe(200)
    expect(res.headers.get('x-middleware-rewrite')).toBeNull()
  })

  it.each([['garbage', 'garbage'], ['forged', signResult(result, 'other-secret')]])('shows the not-found page with a 404 for a %s token', (_, token) => {
    const res = run(token)
    expect(res.status).toBe(404)
    expect(res.headers.get('x-middleware-rewrite')).toBe('http://localhost/_not-found')
  })

  it('returns 404 when no secret is set', () => {
    vi.stubEnv('RESULT_SECRET', '')
    expect(run(signResult(result, 'scratch-secret')).status).toBe(404)
  })
})
