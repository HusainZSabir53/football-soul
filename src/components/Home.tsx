'use client'

import { useLayoutEffect, useState } from 'react'
import { Chat, loadChat } from './Chat'
import { Notice } from './Notice'
import { Shirt } from './Shirt'

const notch = { position: 'absolute', left: 53, width: 20, height: 20, borderRadius: '50%', background: '#F1E9D8' } as const
const fan = { position: 'absolute', width: 116, height: 172, boxSizing: 'border-box', border: '4px solid #fff', padding: 8, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxShadow: '3px 3px 0 #17140F' } as const

const ART_W = 360
const ART_H = 486

export function Home() {
  const [started, setStarted] = useState(false)
  // Next keeps this page alive (hidden) after the chat moves to the result; coming back starts fresh.
  // A saved chat (after a reload) opens straight into the chat; a result clears it, so coming back shows the cover.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage can only be read after hydration
    if (loadChat()) setStarted(true)
    return () => setStarted(false)
  }, [])
  if (started) return <Chat onExit={() => setStarted(false)} />

  return (
    <div style={{ minHeight: '100svh', maxHeight: '100svh', height: '100svh', boxSizing: 'border-box', position: 'relative', overflow: 'hidden', background: '#F1E9D8', color: '#17140F', padding: '0 20px 20px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 36, borderBottom: '3px double #17140F', font: '500 10px/1 var(--m)', letterSpacing: '0.06em' }}>
        <span>No. 001 · Season 26/27 · Price: FREE</span>
        <span>MATCHDAY</span>
      </div>
      <p style={{ flex: 'none', margin: '10px 0 0', font: '700 13px/1 var(--c)', letterSpacing: '0.2em', textTransform: 'uppercase' }}>The matchday programme for new fans</p>
      <h1 style={{ flex: 'none', margin: '4px 0 0', paddingBottom: 6, borderBottom: '6px solid #17140F', fontFamily: 'var(--d)', fontWeight: 900, fontSize: 'min(62px, calc((100vw - 40px) * 0.177))', lineHeight: 0.95, letterSpacing: '-0.005em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
        Football <span style={{ color: '#D7262E' }}>Soul</span>
      </h1>

      {/* The art is zoomed down to the height left between headline and CTA, so the cover never scrolls. */}
      <div style={{ flex: 1, minHeight: 0, containerType: 'size', paddingTop: 10, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <div style={{ position: 'relative', zoom: `min(1, tan(atan2(100cqh, ${ART_H}px)), tan(atan2(100cqw, ${ART_W}px)))` }}>
      <div className="rise" style={{ position: 'relative', background: '#D7262E', color: '#F1E9D8', padding: '14px 16px 18px' }}>
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(#00000044 1.2px, transparent 1.4px)', backgroundSize: '6px 6px', maskImage: 'linear-gradient(200deg, #000 5%, transparent 60%)', WebkitMaskImage: 'linear-gradient(200deg, #000 5%, transparent 60%)' }} />
        <p aria-hidden="true" style={{ position: 'relative', margin: '0 0 6px', font: '700 12px/1 var(--c)', letterSpacing: '0.22em', textTransform: 'uppercase' }}>Cover story · Page 1</p>
        <h2 style={{ position: 'relative', margin: 0, fontFamily: 'var(--d)', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '-0.005em', display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
          <span style={{ fontSize: 46, lineHeight: 0.9 }}>What&apos;s your</span>
          <span style={{ fontSize: 86, lineHeight: 0.8, marginTop: 4 }}>Football</span>
          <span style={{ display: 'inline-block', marginTop: 10, padding: '2px 12px 0', background: '#FFD23F', color: '#17140F', fontSize: 118, lineHeight: 0.8, borderRadius: '2px 8px 3px 6px', transform: 'rotate(-1.5deg)' }}>Soul?</span>
        </h2>
      </div>

            <div className="stamp" aria-hidden="true" style={{ position: 'absolute', right: -10, top: 22, width: 92, height: 92, boxSizing: 'border-box', borderRadius: '50%', border: '3px solid #17140F', background: '#F1E9D8', transform: 'rotate(12deg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: 78, height: 78, boxSizing: 'border-box', borderRadius: '50%', border: '1px solid #17140F', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, font: '700 11px/1 var(--c)', letterSpacing: '0.08em', textAlign: 'center', textTransform: 'uppercase' }}>
          <span style={{ font: '900 26px/0.9 var(--d)', color: '#D7262E' }}>FREE</span>
          <span>2 min ·</span>
          <span>no sign-up</span>
        </div>
      </div>
      <div aria-hidden="true" style={{ position: 'relative', width: ART_W, height: 240, margin: '-26px auto 0' }}>
        <div className="fanL" style={{ ...fan, left: 0, top: 52, background: '#1F5D3A', color: '#F1E9D8', transform: 'rotate(-3deg)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', font: '500 10px/1 var(--m)' }}><span>No. 008</span><span>GK</span></div>
          <div style={{ alignSelf: 'center' }}><Shirt size={62} fill="#FFD23F" text="8" textFill="#17140F" /></div>
          <span style={{ font: '900 22px/0.88 var(--d)', textTransform: 'uppercase' }}>The<br />Grafter</span>
        </div>
        <div className="fanR" style={{ ...fan, right: 0, top: 40, zIndex: 1, background: '#1F4FB8', color: '#F1E9D8', transform: 'rotate(3deg)', textAlign: 'right' }}>
          <div style={{ display: 'flex', flexDirection: 'row-reverse', justifyContent: 'space-between', font: '500 10px/1 var(--m)' }}><span>No. 004</span><span>CB</span></div>
          <div style={{ alignSelf: 'center' }}><Shirt size={62} fill="#F1E9D8" text="4" textFill="#1F4FB8" /></div>
          <span style={{ font: '900 22px/0.88 var(--d)', textTransform: 'uppercase' }}>The<br />Loyalist</span>
        </div>
        <div style={{ position: 'absolute', left: 100, top: 0, width: 160, height: 234, boxSizing: 'border-box', border: '4px solid #fff', background: '#FFD23F', color: '#17140F', padding: '9px 10px 10px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', transform: 'rotate(-1deg)', boxShadow: '4px 4px 0 #17140F', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, backgroundImage: 'radial-gradient(#17140F55 1.2px, transparent 1.4px)', backgroundSize: '6px 6px' }} />
          <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', font: '500 11px/1 var(--m)' }}><span>No. 117</span><span>YOU?</span></div>
          <div style={{ position: 'relative', alignSelf: 'center' }}><Shirt size={92} fill="#D7262E" text="11" textFill="#F1E9D8" collar /></div>
          <span style={{ position: 'relative', font: '900 36px/0.85 var(--d)', textTransform: 'uppercase', background: '#FFD23F', alignSelf: 'flex-start', paddingRight: 6 }}>The<br />Show-<br />stopper</span>
        </div>
      </div>
      </div>
      </div>

      <p style={{ flex: 'none', margin: '10px 0 0', paddingLeft: 12, borderLeft: '4px solid #17140F', font: '500 clamp(13px, 2.4svh, 16px)/1.4 Barlow, sans-serif' }}>
        Chat with Gaffer about football and about you. Get a player, a legend, a team and a style that fit you.
      </p>

      <button
        type="button"
        className="tk"
        onClick={() => setStarted(true)}
        style={{ flex: 'none', position: 'relative', display: 'flex', width: '100%', height: 'clamp(72px, 11svh, 84px)', marginTop: 14, padding: 0, boxSizing: 'border-box', background: '#FFD23F', border: '2px solid #17140F', color: '#17140F', textAlign: 'left', transform: 'rotate(-1deg)' }}
      >
        <span aria-hidden="true" style={{ ...notch, top: -11 }} />
        <span aria-hidden="true" style={{ ...notch, bottom: -11 }} />
        <span style={{ width: 64, flex: 'none', boxSizing: 'border-box', borderRight: '2px dashed #17140F', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 clamp(12px, 1.8svh, 15px)/1 var(--c)', letterSpacing: '0.12em', whiteSpace: 'nowrap', writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>ADMIT ONE</span>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 14px 0 16px' }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ font: '500 10px/1 var(--m)', letterSpacing: '0.1em' }}>GATE 1 · KICK-OFF NOW</span>
            <span style={{ fontFamily: 'var(--c)', fontWeight: 700, fontSize: 'min(28px, 6.9vw)', lineHeight: 0.9, letterSpacing: '0.02em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>Kick off the chat</span>
          </span>
          <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="21" fill="#17140F" />
            <path d="M13 22h17M24 15l7 7-7 7" fill="none" stroke="#FFD23F" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </button>
      <div style={{ marginTop: 10 }}><Notice /></div>
    </div>
  )
}
