import { headers } from 'next/headers'
import { ImageResponse } from 'next/og'
import { kitNumber, LINE_HEIGHT, soulLines } from '@/lib/picks'
import { cardData, IMMUTABLE } from './cardData'

export const alt = 'My football soul'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

// The wide link preview; Share and Save use the 9:16 card at ./card.
export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const data = await cardData(token)
  if (!data) return new Response('Not found', { status: 404 })
  const { result, cells, fonts } = data
  const host = (await headers()).get('host') ?? ''
  const no = kitNumber(result.soul)
  const lines = soulLines(result.soul, 520, 1.5, 290)

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#F1E9D8', color: '#17140F', fontFamily: 'Barlow', padding: '36px 44px 40px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: 600 }}>
          <div style={{ display: 'flex', fontFamily: 'DM Mono', fontSize: 18, letterSpacing: '0.06em' }}>No. 001 · Season 26/27 · Price: FREE</div>
          <div style={{ display: 'flex', marginTop: 8, paddingBottom: 6, borderBottom: '8px solid #17140F', width: 380, fontFamily: 'Big Shoulders', fontSize: 62, lineHeight: 0.95 }}>
            FOOTBALL&nbsp;<span style={{ color: '#D7262E' }}>SOUL</span>
          </div>
          <div style={{ display: 'flex', flex: 1, marginTop: 30, marginRight: 30, padding: 9, backgroundImage: 'linear-gradient(135deg,#FFD23F,#F1E9D8,#1F4FB8,#F1E9D8,#D7262E,#F1E9D8,#1F5D3A,#FFD23F)', transform: 'rotate(-2deg)', boxShadow: '8px 8px 0px 0px #17140F' }}>
            <div style={{ display: 'flex', flexDirection: 'column', position: 'relative', width: '100%', background: '#FFD23F', border: '6px solid #fff', padding: '18px 22px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <span style={{ fontFamily: 'DM Mono', fontSize: 22, lineHeight: 1, background: '#17140F', color: '#FFD23F', padding: '6px 10px' }}>No. {no}</span>
                <span style={{ fontFamily: 'Barlow Condensed', fontSize: 26, letterSpacing: '0.16em' }}>MY FOOTBALL SOUL IS</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1, fontFamily: 'Big Shoulders', textTransform: 'uppercase' }}>
                {lines.map((l, i) => (
                  <div key={i} style={{ display: 'flex', fontSize: l.size, lineHeight: LINE_HEIGHT }}>{l.text}</div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, marginLeft: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', border: '4px solid #17140F', background: '#FBF7EC' }}>
            {cells.map(([name, value], i) => (
              <div key={name} style={{ display: 'flex', flexDirection: 'column', padding: '10px 16px 8px', ...(i < 3 && { borderBottom: '3px solid #17140F' }) }}>
                <div style={{ display: 'flex', fontFamily: 'DM Mono', fontSize: 16, letterSpacing: '0.08em' }}>{name}</div>
                <div style={{ display: 'flex', marginTop: 2, fontFamily: 'Big Shoulders', fontSize: Math.min(44, Math.floor(420 / (value.length * 0.5))), lineHeight: 0.95, textTransform: 'uppercase' }}>{value}</div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 'auto', background: '#17140F', color: '#F1E9D8', padding: '14px 18px' }}>
            <div style={{ display: 'flex', fontFamily: 'Big Shoulders', fontSize: 40, lineHeight: 0.95, color: '#FFD23F' }}>WHAT&apos;S YOURS?</div>
            <div style={{ display: 'flex', marginTop: 6, fontFamily: 'DM Mono', fontSize: 22, color: '#FFD23F' }}>{host}</div>
          </div>
        </div>
      </div>
    ),
    { ...size, headers: IMMUTABLE, fonts },
  )
}
