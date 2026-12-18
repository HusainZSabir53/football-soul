import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { headers } from 'next/headers'
import { ImageResponse } from 'next/og'
import { resultSecret } from '@/lib/env'
import { findPicks, kitNumber, LINE_HEIGHT, soulLines } from '@/lib/picks'
import { loadProfiles } from '@/lib/profiles'
import { verifyResult } from '@/lib/resultToken'

export const alt = 'My football soul'
export const size = { width: 1080, height: 1920 }
export const contentType = 'image/png'

const font = (file: string) => readFile(join(process.cwd(), 'assets/fonts', file))
const k = 2.5 // the design is 432x768; the card is 1080x1920

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const secret = resultSecret()
  const result = secret ? verifyResult(token, secret) : null
  const picks = result && findPicks(result, loadProfiles())
  if (!result || !picks) return new Response('Not found', { status: 404 })

  const [display, mono, barlow, condensed] = await Promise.all([
    font('BigShouldersDisplay-Black.ttf'),
    font('DMMono-Medium.ttf'),
    font('Barlow-Medium.ttf'),
    font('BarlowCondensed-Bold.ttf'),
  ])
  const host = (await headers()).get('host') ?? ''
  const no = kitNumber(result.soul)
  const cells: [string, string][] = [
    ['PLAYER', picks.player.name],
    ['TEAM', picks.team.name],
    ['LEGEND TWIN', picks.legend.name],
    ['STYLE', picks.style.name],
  ]
  const lines = soulLines(result.soul, 310, 1.2, 200)

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', position: 'relative', background: '#F1E9D8', color: '#17140F', fontFamily: 'Barlow', padding: `${22 * k}px ${28 * k}px ${26 * k}px` }}>
        <div style={{ display: 'flex', fontFamily: 'DM Mono', fontSize: 10 * k, letterSpacing: '0.06em' }}>No. 001 · Season 26/27 · Price: FREE</div>
        <div style={{ display: 'flex', marginTop: 8 * k, paddingBottom: 6 * k, borderBottom: `${6 * k}px solid #17140F`, width: 276 * k, fontFamily: 'Big Shoulders', fontSize: 44 * k, lineHeight: 0.95 }}>
          FOOTBALL&nbsp;<span style={{ color: '#D7262E' }}>SOUL</span>
        </div>

        <div style={{ display: 'flex', marginTop: 28 * k, marginLeft: 6 * k, marginRight: 6 * k, padding: 7 * k, backgroundImage: 'linear-gradient(135deg,#FFD23F,#F1E9D8,#1F4FB8,#F1E9D8,#D7262E,#F1E9D8,#1F5D3A,#FFD23F)', transform: 'rotate(-3deg)', boxShadow: `${5 * k}px ${5 * k}px 0px 0px #17140F` }}>
          <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', width: '100%', background: '#FFD23F', border: `${4 * k}px solid #fff`, padding: `${16 * k}px ${16 * k}px ${14 * k}px` }}>
            <div style={{ position: 'absolute', right: 6 * k, top: 6 * k, width: 116 * k, height: 116 * k, display: 'flex', transform: 'rotate(6deg)' }}>
              <svg width={116 * k} height={116 * k} viewBox="0 0 64 64">
                <path d="M22 6L11 10 3 22l8 6 5-4v34h32V24l5 4 8-6-8-12-11-4c-1.5 4.5-5 7-10 7s-8.5-2.5-10-7z" fill="#D7262E" stroke="#17140F" strokeWidth="1.2" />
                <path d="M22 6c1.5 4.5 5 7 10 7s8.5-2.5 10-7" fill="none" stroke="#F1E9D8" strokeWidth="1.5" />
              </svg>
              <div style={{ position: 'absolute', left: 0, right: 0, top: 41 * k, display: 'flex', justifyContent: 'center', fontFamily: 'Big Shoulders', fontSize: 26 * k * 1.8, lineHeight: 1, color: '#F1E9D8' }}>{no}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8 * k, width: 190 * k, height: 104 * k }}>
              <span style={{ fontFamily: 'DM Mono', fontSize: 15 * k, lineHeight: 1, background: '#17140F', color: '#FFD23F', padding: `${4 * k}px ${7 * k}px` }}>No. {no}</span>
              <span style={{ fontFamily: 'Barlow Condensed', fontSize: 17 * k, letterSpacing: '0.16em' }}>MY FOOTBALL SOUL IS</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 6 * k, fontFamily: 'Big Shoulders', textTransform: 'uppercase' }}>
              {lines.map((l, i) => (
                <div key={i} style={{ display: 'flex', fontSize: l.size * k, lineHeight: LINE_HEIGHT }}>{l.text}</div>
              ))}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 16 * k, border: `${2 * k}px solid #17140F` }}>
              {cells.map(([name, value], i) => (
                <div key={name} style={{ display: 'flex', flexDirection: 'column', width: '50%', boxSizing: 'border-box', padding: `${7 * k}px ${10 * k}px ${6 * k}px`, ...(i % 2 === 0 && { borderRight: `${2 * k}px solid #17140F` }), ...(i < 2 && { borderBottom: `${2 * k}px solid #17140F` }) }}>
                  <div style={{ display: 'flex', fontFamily: 'DM Mono', fontSize: 10 * k, letterSpacing: '0.08em' }}>{name}</div>
                  <div style={{ display: 'flex', marginTop: 3 * k, fontFamily: 'Big Shoulders', fontSize: Math.min(30, Math.floor(130 / (value.length * 0.5))) * k, lineHeight: 0.95, textTransform: 'uppercase' }}>{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 * k, marginTop: 'auto', background: '#17140F', color: '#F1E9D8', padding: `${12 * k}px ${16 * k}px` }}>
          <div style={{ display: 'flex', fontFamily: 'Big Shoulders', fontSize: 34 * k, lineHeight: 0.95, color: '#FFD23F' }}>WHAT&apos;S YOURS?</div>
          <div style={{ display: 'flex', fontSize: 14 * k }}>Find your football soul in 2 minutes</div>
          <div style={{ display: 'flex', fontSize: 14 * k }}>
            <span style={{ fontFamily: 'DM Mono', color: '#FFD23F', borderBottom: `${2 * k}px dashed #FFD23F` }}>{host}</span>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      // A token always draws the same card, so the CDN can keep it instead of rendering every fetch.
      headers: { 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
      fonts: [
        { name: 'Big Shoulders', data: display, style: 'normal', weight: 900 },
        { name: 'DM Mono', data: mono, style: 'normal', weight: 500 },
        { name: 'Barlow', data: barlow, style: 'normal', weight: 500 },
        { name: 'Barlow Condensed', data: condensed, style: 'normal', weight: 700 },
      ],
    },
  )
}
