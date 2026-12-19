import { afterEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/chat/route'
import Page from '@/app/r/[token]/page'
import { signResult } from '@/lib/resultToken'

vi.mock('@/lib/chatHandler', () => ({
  handleChat: async (_b: unknown, _i: unknown, deps: { secret: string }) => ({
    status: 200,
    body: {
      token: signResult(
        { soul: 'The Show-Stopper', playerId: 'p', legendId: 'l', teamId: 't', styleId: 's', why: 'x' },
        deps.secret,
      ),
    },
  }),
}))
vi.mock('@/lib/llm', () => ({ createGroqLlm: () => ({}) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/store', () => ({ PgStore: class {} }))

afterEach(() => vi.unstubAllEnvs())

it('a RESULT_SECRET with a trailing newline signs in the route and verifies on the page', async () => {
  for (const [k, v] of Object.entries({
    RESULT_SECRET: 'a-long-random-secret\n',
    GROQ_API_KEY: 'k',
    DATABASE_URL: 'postgres://x',
    GROQ_PRICE_IN_PER_M: '1',
    GROQ_PRICE_OUT_PER_M: '1',
  }))
    vi.stubEnv(k, v)
  const res = await POST(new NextRequest('http://localhost/api/chat', { method: 'POST', body: '{}' }))
  const { token } = await res.json()
  const page = await Page({ params: Promise.resolve({ token }) } as Parameters<typeof Page>[0])
  expect(page).toBeTruthy()
})
