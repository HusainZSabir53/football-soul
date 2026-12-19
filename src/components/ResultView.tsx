import Image from 'next/image'
import Link from 'next/link'
import { findPicks, fitName, kitNumber, soulLines } from '@/lib/picks'
import type { Profile } from '@/lib/profiles'
import type { SoulResult } from '@/lib/resultToken'
import { Shirt } from './Shirt'
import { ShareButton } from './ShareButton'

const label = (color?: string) => ({ font: '700 12px/1 var(--c)', letterSpacing: '0.16em', textTransform: 'uppercase', color }) as const
const slotName = (size: number) => ({ font: `900 ${size}px/0.95 var(--d)`, textTransform: 'uppercase', overflowWrap: 'anywhere' }) as const
const body = { font: '500 14px/1.35 Barlow, sans-serif' } as const

export type Photo = { file: string; author: string; licence: string; licenceUrl: string; source: string }

function Face({ photo, name, width }: { photo: Photo; name: string; width: number }) {
  return (
    <Image src={photo.file} alt={name} width={width} height={Math.round(width * 1.25)} unoptimized style={{ display: 'block', flex: 'none', objectFit: 'cover', border: '3px solid #fff', boxShadow: '2px 2px 0 #17140F' }} />
  )
}

function Slot({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div style={{ position: 'relative', border: '2px dashed #17140F', padding: 9 }}>
      <span style={{ position: 'absolute', top: -9, left: 10, background: '#F1E9D8', padding: '0 5px', font: '500 10px/1 var(--m)' }}>SLOT 0{n}</span>
      {children}
    </div>
  )
}

function Expired() {
  return (
    <main style={{ maxWidth: 480, margin: '0 auto', minHeight: '100dvh', boxSizing: 'border-box', background: '#F1E9D8', padding: '60px 20px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <h1 style={{ margin: 0, font: '900 46px/0.9 var(--d)', textTransform: 'uppercase' }}>This result&apos;s picks have changed.</h1>
      <Link href="/" style={{ ...label(), fontSize: 20, color: '#17140F', borderBottom: '2px solid #17140F', alignSelf: 'flex-start', paddingBottom: 4 }}>
        Find your own football soul
      </Link>
    </main>
  )
}

// A visitor opened someone else's link: same page, about "them", with a way into the quiz.
function FindYours({ ticket }: { ticket?: boolean }) {
  const text = { font: '700 min(25px, 6vw)/0.95 var(--c)', letterSpacing: '0.03em', textTransform: 'uppercase', whiteSpace: 'nowrap' } as const
  if (!ticket)
    return (
      <Link href="/" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 60, marginTop: 26, padding: '0 16px', background: '#17140F', color: '#FFD23F', textDecoration: 'none', boxShadow: '4px 4px 0 #D7262E' }}>
        <span style={text}>Find your football soul</span>
        <span aria-hidden="true" style={{ font: '700 26px/1 var(--c)' }}>→</span>
      </Link>
    )
  const notch = { position: 'absolute', left: 53, width: 20, height: 20, borderRadius: '50%', background: '#F1E9D8' } as const
  return (
    <Link href="/" style={{ position: 'relative', display: 'flex', height: 76, marginTop: 34, background: '#D7262E', border: '2px solid #17140F', color: '#F1E9D8', textDecoration: 'none', transform: 'rotate(1deg)' }}>
      <span aria-hidden="true" style={{ ...notch, top: -11 }} />
      <span aria-hidden="true" style={{ ...notch, bottom: -11 }} />
      <span aria-hidden="true" style={{ width: 64, flex: 'none', boxSizing: 'border-box', background: '#17140F', color: '#FFD23F', borderRight: '2px dashed #F1E9D8', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 12px/1 var(--c)', letterSpacing: '0.08em', whiteSpace: 'nowrap', writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>ADMIT ONE</span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '0 14px' }}>
        <span style={{ ...text, fontSize: 'min(24px, 5.4vw)' }}>Find your football soul</span>
        <span aria-hidden="true" style={{ font: '700 26px/1 var(--c)' }}>→</span>
      </span>
    </Link>
  )
}

export function ResultView({ result, profiles, token, photos = {}, mine = false }: { result: SoulResult; profiles: Profile[]; token: string; photos?: Record<string, Photo>; mine?: boolean }) {
  const picks = findPicks(result, profiles)
  if (!picks) return <Expired />
  const { player, legend, team, style } = picks
  const [first, ...rest] = team.follow.facts
  const no = kitNumber(result.soul)
  const credited = [player, legend, team].filter((p) => photos[p.id])
  const your = mine ? 'Your' : 'Their'

  return (
    <main style={{ maxWidth: 480, margin: '0 auto', boxSizing: 'border-box', overflow: 'hidden', background: '#F1E9D8', padding: '0 20px 24px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 36, borderBottom: '3px double #17140F', font: '500 10px/1 var(--m)', letterSpacing: '0.06em' }}>
        <span>No. 001 · Season 26/27 · Price: FREE</span>
        <span>PAGE 1</span>
      </div>
      <div style={{ ...label(), display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 12, letterSpacing: '0.2em' }}>
        <span>Football Soul</span>
        <span>{your} sticker album</span>
      </div>

      <section className="peel" style={{ position: 'relative', margin: '14px 6px 0', padding: 7, background: 'conic-gradient(from 30deg,#FFD23F,#F1E9D8,#1F4FB8,#F1E9D8,#D7262E,#FFD23F,#F1E9D8,#1F5D3A,#F1E9D8,#FFD23F)', transform: 'rotate(-2deg)', boxShadow: '4px 4px 0 #17140F' }}>
        <div style={{ position: 'relative', overflow: 'hidden', background: '#FFD23F', border: '4px solid #fff', padding: '12px 14px 14px' }}>
          <div aria-hidden="true" style={{ position: 'absolute', right: -36, top: -24, width: 220, height: 220, borderRadius: '50%', backgroundImage: 'radial-gradient(#17140F44 1.3px,transparent 1.5px)', backgroundSize: '7px 7px' }} />
          <div style={{ position: 'absolute', right: 2, top: 4, transform: 'rotate(5deg)' }}>
            <Shirt size={130} fill="#D7262E" text={String(no)} textFill="#F1E9D8" collar />
          </div>
          <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start', minHeight: 112 }}>
            <span style={{ font: '500 15px/1 var(--m)', background: '#17140F', color: '#FFD23F', padding: '4px 7px' }}>No. {no}</span>
            <span style={label()}>{your} football soul</span>
          </div>
          <h1 aria-label={result.soul} style={{ position: 'relative', margin: '14px 0 0', fontFamily: 'var(--d)', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '-0.005em' }}>
            {soulLines(result.soul, 300).map((l, i) => (
              <span key={i} aria-hidden="true" style={{ display: 'block', fontSize: l.size, lineHeight: 0.85 }}>{l.text}</span>
            ))}
          </h1>
        </div>
      </section>
      {!mine && <FindYours />}

      <section style={{ position: 'relative', marginTop: 30, padding: '54px 0 12px', borderTop: '3px double #17140F', borderBottom: '1px solid #17140F' }}>
        <span aria-hidden="true" style={{ position: 'absolute', left: -2, top: 4, height: 56, overflow: 'hidden', font: '900 130px/1.05 var(--d)', color: '#D7262E' }}>“</span>
        <p style={{ margin: 0, font: '500 17px/1.5 Barlow, sans-serif' }}>{result.why}</p>
        <p style={{ margin: '10px 0 0', font: '500 11px/1 var(--m)', letterSpacing: '0.06em' }}>GAFFER, {your.toUpperCase()} FOOTBALL-MAD MATE</p>
      </section>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 30, paddingBottom: 4, borderBottom: '6px solid #17140F' }}>
        <h2 style={{ margin: 0, font: '900 46px/0.9 var(--d)' }}>{your.toUpperCase()} ALBUM</h2>
        <span style={{ font: '500 10px/1.2 var(--m)', letterSpacing: '0.06em', textAlign: 'right' }}>4 SLOTS<br />ALL FILLED</span>
      </div>

      <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', gap: 22 }}>
        <Slot n={1}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, boxSizing: 'border-box', background: '#FBF7EC', border: '3px solid #fff', padding: 12, transform: 'rotate(1.5deg)' }}>
            {photos[player.id] ? <Face photo={photos[player.id]} name={player.name} width={88} /> : <Shirt size={88} fill="#D7262E" text={player.name[0]} textFill="#F1E9D8" />}
            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={label()}>Follow this player</span>
              <span style={slotName(fitName(player.name, 170, 33))}>{player.name}</span>
              <span style={{ font: '500 11px/1.2 var(--m)' }}>{player.club} · {player.league}</span>
              <span style={{ ...body, marginTop: 2 }}>{player.bio}</span>
            </div>
          </div>
        </Slot>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 14 }}>
          <div style={{ position: 'relative', border: '2px dashed #17140F', padding: 8 }}>
            <span style={{ position: 'absolute', top: -9, left: 8, background: '#F1E9D8', padding: '0 5px', font: '500 10px/1 var(--m)' }}>SLOT 02</span>
            <div style={{ height: '100%', boxSizing: 'border-box', background: '#1F4FB8', color: '#F1E9D8', border: '3px solid #fff', padding: '12px 10px', transform: 'rotate(-2deg)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {photos[legend.id] ? <Face photo={photos[legend.id]} name={legend.name} width={72} /> : <Shirt size={58} fill="#D7262E" text={legend.name[0]} textFill="#F1E9D8" />}
              <span style={label('#FFD23F')}>Legend twin</span>
              <span style={slotName(fitName(legend.name, 115, 31))}>{legend.name}</span>
              <span style={body}>{legend.bio}</span>
            </div>
          </div>
          <div style={{ position: 'relative', border: '2px dashed #17140F', padding: 8 }}>
            <span style={{ position: 'absolute', top: -9, left: 8, background: '#F1E9D8', padding: '0 5px', font: '500 10px/1 var(--m)' }}>SLOT 03</span>
            <div style={{ height: '100%', boxSizing: 'border-box', background: '#FFD23F', border: '3px solid #fff', padding: '12px 10px', transform: 'rotate(2deg)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {photos[team.id] ? (
                <Image src={photos[team.id].file} alt={`${team.name} crest`} width={64} height={64} unoptimized style={{ display: 'block', objectFit: 'contain' }} />
              ) : (
                <svg aria-hidden="true" width="76" height="58" viewBox="0 0 76 58"><path d="M6 8h64v24H6z" fill="#D7262E" stroke="#17140F" strokeWidth="1.5" /><path d="M20 8v24M32 8v24M44 8v24M56 8v24" stroke="#F1E9D8" strokeWidth="4" /><path d="M12 32v14M24 32v14M36 32v14M48 32v14M60 32v14" stroke="#D7262E" strokeWidth="4" /></svg>
              )}
              <span style={label()}>{your} team</span>
              <span style={slotName(fitName(team.name, 115, 31))}>{team.name}</span>
              <span style={body}>{team.bio}</span>
            </div>
          </div>
        </div>

        <Slot n={4}>
          <div style={{ boxSizing: 'border-box', background: '#1F5D3A', color: '#F1E9D8', border: '3px solid #fff', padding: '10px 10px 14px', transform: 'rotate(-1deg)' }}>
            <Image src={`/styles/${style.id}.svg`} alt={`${style.name} pitch diagram`} width={320} height={200} style={{ display: 'block', width: '100%', height: 'auto' }} />
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={label('#FFD23F')}>{your} style</span>
              <span style={slotName(fitName(style.name, 290, 40))}>{style.name}</span>
              <span style={{ ...body, lineHeight: 1.4 }}>{style.bio}</span>
            </div>
          </div>
        </Slot>
      </div>

      <article style={{ marginTop: 34 }}>
        <p style={{ ...label(), margin: 0, letterSpacing: '0.2em' }}>FEATURE · A NEW FAN&apos;S GUIDE</p>
        <h2 style={{ margin: '8px 0 0', paddingBottom: 8, borderBottom: '3px double #17140F', fontFamily: 'var(--d)', fontWeight: 900, fontSize: fitName(team.name, 330, 47), lineHeight: 0.88, textTransform: 'uppercase', overflowWrap: 'anywhere' }}>
          Start following<br />{team.name}
        </h2>
        <p className="dropcap" style={{ margin: '14px 0 0', font: '400 15px/1.5 Barlow, sans-serif' }}>{first}</p>
        {rest.map((f) => (
          <p key={f} style={{ margin: '10px 0 0', paddingTop: 10, borderTop: '1px solid #17140F', font: '400 15px/1.5 Barlow, sans-serif' }}>{f}</p>
        ))}
      </article>

      <a
        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${team.name} ${team.follow.classicMatch} highlights`)}`}
        target="_blank"
        rel="noopener noreferrer"
        style={{ position: 'relative', display: 'flex', marginTop: 26, background: '#FFD23F', border: '2px solid #17140F', transform: 'rotate(-1deg)', color: 'inherit', textDecoration: 'none' }}
      >
        <span aria-hidden="true" style={{ position: 'absolute', left: 41, top: -11, width: 20, height: 20, borderRadius: '50%', background: '#F1E9D8' }} />
        <span aria-hidden="true" style={{ position: 'absolute', left: 41, bottom: -11, width: 20, height: 20, borderRadius: '50%', background: '#F1E9D8' }} />
        <span aria-hidden="true" style={{ width: 52, flex: 'none', boxSizing: 'border-box', background: '#17140F', borderRight: '2px dashed #F1E9D8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="24" height="24" viewBox="0 0 24 24"><path d="M6 3l15 9-15 9z" fill="#FFD23F" /></svg>
        </span>
        <div style={{ flex: 1, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 5 }}>
          <span style={{ ...label(), fontSize: 13, letterSpacing: '0.18em' }}>Watch this first</span>
          <span style={{ font: '500 15px/1.35 Barlow, sans-serif' }}>{team.follow.classicMatch}</span>
        </div>
      </a>

      {mine ? (
        <>
          <ShareButton token={token} soul={result.soul} />
          <Link href="/" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 52, marginTop: 14, borderBottom: '2px solid #17140F', color: '#17140F', textDecoration: 'none', font: '700 17px/1 var(--c)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            <span>Not you? Take it again</span>
            <span aria-hidden="true">→</span>
          </Link>
        </>
      ) : (
        <FindYours ticket />
      )}
      {credited.length > 0 && (
        <p style={{ margin: '18px 0 0', font: '400 10px/1.5 var(--m)', color: '#5C5446' }}>
          Images:{' '}
          {credited.map((p, i) => {
            const c = photos[p.id]
            return (
              <span key={p.id}>
                {i > 0 && '; '}
                <a href={c.source} style={{ color: 'inherit' }}>{p.name}</a> by {c.author}, {c.licenceUrl ? <a href={c.licenceUrl} style={{ color: 'inherit' }}>{c.licence}</a> : c.licence}
              </span>
            )
          })}
          , via Wikimedia Commons.
          {photos[team.id] && ' Club crests are trademarks of their clubs; Football Soul is not linked to any club.'}
        </p>
      )}
    </main>
  )
}
