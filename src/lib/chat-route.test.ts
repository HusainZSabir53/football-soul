import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from '@/app/api/chat/route'

const post = () =>
  new NextRequest('http://localhost/api/chat', { method: 'POST', body: JSON.stringify({ history: [] }) })

afterEach(() => vi.unstubAllEnvs())

describe('POST /api/chat config', () => {
  it.each(['RESULT_SECRET', 'GROQ_API_KEY', 'DATABASE_URL', 'GROQ_PRICE_IN_PER_M', 'GROQ_PRICE_OUT_PER_M'])(
    'returns 500 server_config when %s is missing or empty',
    async (missing) => {
      const env = {
        RESULT_SECRET: 's',
        GROQ_API_KEY: 'k',
        DATABASE_URL: 'postgres://x',
        GROQ_PRICE_IN_PER_M: '1',
        GROQ_PRICE_OUT_PER_M: '1',
      }
      for (const [k, v] of Object.entries(env)) vi.stubEnv(k, k === missing ? '' : v)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const res = await POST(post())
      expect(res.status).toBe(500)
      expect(await res.json()).toEqual({ error: 'server_config' })
    },
  )
})
