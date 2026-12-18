import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import sample from '@/lib/__fixtures__/profiles.sample.json'
import { signResult } from '@/lib/resultToken'
import { validateProfiles } from '@/lib/profiles'
import { generateMetadata } from './page'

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
