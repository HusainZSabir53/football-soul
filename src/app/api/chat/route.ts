import { randomUUID } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { handleChat } from '@/lib/chatHandler'
import { resultSecret } from '@/lib/env'
import { createGroqLlm } from '@/lib/llm'
import { loadProfiles } from '@/lib/profiles'
import { PgStore } from '@/lib/store'

// Room for one short rate-limit wait plus retry on top of the 25s model timeout.
export const maxDuration = 60

const REQUIRED_ENV = [
  'RESULT_SECRET',
  'GROQ_API_KEY',
  'DATABASE_URL',
  'GROQ_PRICE_IN_PER_M',
  'GROQ_PRICE_OUT_PER_M',
] as const

const COOKIE = { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 * 365, path: '/' } as const

export async function POST(request: NextRequest) {
  const missing = REQUIRED_ENV.filter((k) => !process.env[k]?.trim())
  if (missing.length) {
    console.error(`chat route: missing env ${missing.join(', ')}`)
    return NextResponse.json({ error: 'server_config' }, { status: 500 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    body = null
  }

  const existing = request.cookies.get('fs_device')?.value
  const device = existing || randomUUID()
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'

  let res: NextResponse
  try {
    const out = await handleChat(
      body,
      { device, ip },
      {
        llm: createGroqLlm(process.env.GROQ_API_KEY!),
        store: new PgStore(process.env.DATABASE_URL!),
        secret: resultSecret()!,
        profiles: loadProfiles(),
      },
    )
    res = NextResponse.json(out.body, { status: out.status })
    // Marks this browser as the owner of its latest result, so /r/<token> can tell owner from visitor.
    if (out.body.kind === 'result' && typeof out.body.token === 'string')
      res.cookies.set('fs_mine', out.body.token.split('.')[1], COOKIE)
  } catch (e) {
    console.error('chat route failed', e)
    res = NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
  res.headers.set('Cache-Control', 'no-store')
  if (!existing) res.cookies.set('fs_device', device, COOKIE)
  return res
}
