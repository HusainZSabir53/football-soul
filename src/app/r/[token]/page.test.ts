import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import sample from '@/lib/__fixtures__/profiles.sample.json'
import { signResult } from '@/lib/resultToken'
import { validateProfiles } from '@/lib/profiles'
import Page, { generateMetadata } from './page'

const jar = vi.hoisted(() => new Map<string, string>())
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { name: k, value: jar.get(k) } : undefined) }) }))

vi.mock('@/lib/profiles', async (orig) => ({ ...(await orig<typeof import('@/lib/profiles')>()), loadProfiles: () => validateProfiles(sample) }))

const result = { soul: 'The Joyful Rebel', playerId: 'player-a', legendId: 'legend-a', teamId: 'team-a', styleId: 'style-a', why: 'Because.' }
const meta = (token: string) => generateMetadata({ params: Promise.resolve({ token }) } as never)

describe('generateMetadata', () => {
  beforeEach(() => vi.stubEnv('RESULT_SECRET', 'scratch-secret'))
  afterEach(() => vi.unstubAllEnvs())

  it('names the soul and the picks for a valid token', async () => {
    const m = await meta(signResult(result, 'scratch-secret'))
    const description = 'The Joyful Rebel. Player: Sample Winger, legend twin: Sample Legend One, team: Sample FC. Find yours in 2 minutes.'
    expect(m).toMatchObject({
      title: 'My football soul: The Joyful Rebel',
      description,
      openGraph: { title: 'My football soul: The Joyful Rebel', description },
      twitter: { card: 'summary_large_image', title: 'My football soul: The Joyful Rebel', description },
    })
  })

  it('leaves the site defaults for a forged token and never echoes it', async () => {
    const forged = signResult(result, 'other-secret')
    expect(await meta(forged)).toEqual({})
    expect(await meta('<script>')).toEqual({})
  })

  it('leaves the site defaults for an unknown id', async () => {
    expect(await meta(signResult({ ...result, playerId: 'gone' }, 'scratch-secret'))).toEqual({})
  })
})

describe('Page', () => {
  beforeEach(() => vi.stubEnv('RESULT_SECRET', 'scratch-secret'))
  afterEach(() => {
    vi.unstubAllEnvs()
    jar.clear()
  })
  const render = async (token: string) => (await Page({ params: Promise.resolve({ token }) } as never)) as { props: { mine: boolean } }

  it('shows the owner view when fs_mine matches the token signature', async () => {
    const token = signResult(result, 'scratch-secret')
    jar.set('fs_mine', token.split('.')[1])
    expect((await render(token)).props.mine).toBe(true)
  })

  it('shows the visitor view with no cookie or a cookie for another result', async () => {
    const token = signResult(result, 'scratch-secret')
    expect((await render(token)).props.mine).toBe(false)
    jar.set('fs_mine', signResult({ ...result, soul: 'Another' }, 'scratch-secret').split('.')[1])
    expect((await render(token)).props.mine).toBe(false)
  })
})
