import { NextResponse, type NextRequest } from 'next/server'
import { resultSecret } from '@/lib/env'
import { verifyResult } from '@/lib/resultToken'

// The result page streams, so its notFound() arrives after a 200 status; a bad token is turned away here instead.
export function proxy(request: NextRequest) {
  const token = request.nextUrl.pathname.split('/')[2] ?? ''
  const secret = resultSecret()
  if (secret && verifyResult(token, secret)) return NextResponse.next()
  return NextResponse.rewrite(new URL('/_not-found', request.url), { status: 404 })
}

export const config = { matcher: '/r/:token' }
