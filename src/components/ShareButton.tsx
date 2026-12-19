'use client'

import { useEffect, useRef, useState } from 'react'

// iPadOS reports itself as a Mac; the touch points give it away.
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export function ShareButton({ token, soul }: { token: string; soul: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [url, setUrl] = useState('')
  const card = useRef<File | null>(null)

  // Fetched up front: iOS Safari rejects share() if an await sits between the tap and the call.
  useEffect(() => {
    let live = true
    fetch(`/r/${token}/card`)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => {
        if (live) card.current = new File([b], 'football-soul.png', { type: 'image/png' })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [token])

  useEffect(() => {
    if (state !== 'copied') return
    const t = setTimeout(() => setState('idle'), 3000)
    return () => clearTimeout(t)
  }, [state])

  async function share() {
    const href = window.location.href
    const text = `My football soul is ${soul}. What's yours?`
    const file = card.current
    const data = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text, url: href } : { text, url: href }
    try {
      if (typeof navigator.share !== 'function') throw new Error('no share sheet')
      await navigator.share(data)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(`${text} ${href}`)
        setState('copied')
      } catch {
        setUrl(href)
        setState('failed')
      }
    }
  }

  // <a download> on iOS saves to Files; the share sheet offers "Save Image" to Photos.
  function save(e: React.MouseEvent) {
    const file = card.current
    if (!file || !isIOS() || !navigator.canShare?.({ files: [file] })) return
    e.preventDefault()
    navigator.share({ files: [file] }).catch(() => {})
  }

  const notch = { position: 'absolute', left: 53, width: 20, height: 20, borderRadius: '50%', background: '#F1E9D8' } as const
  return (
    <>
      <button
        type="button"
        className="tk"
        onClick={share}
        style={{ position: 'relative', display: 'flex', width: '100%', height: 76, marginTop: 34, padding: 0, boxSizing: 'border-box', background: '#D7262E', border: '2px solid #17140F', color: '#F1E9D8', textAlign: 'left', transform: 'rotate(1deg)' }}
      >
        <span aria-hidden="true" style={{ ...notch, top: -11 }} />
        <span aria-hidden="true" style={{ ...notch, bottom: -11 }} />
        <span aria-hidden="true" style={{ width: 64, flex: 'none', boxSizing: 'border-box', background: '#17140F', color: '#FFD23F', borderRight: '2px dashed #F1E9D8', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 12px/1 var(--c)', letterSpacing: '0.08em', whiteSpace: 'nowrap', writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>ADMIT ONE</span>
        <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 14px' }}>
          <span style={{ fontFamily: 'var(--c)', fontWeight: 700, fontSize: 'min(27px, 6.4vw)', lineHeight: 0.95, whiteSpace: 'nowrap', letterSpacing: '0.03em', textTransform: 'uppercase' }}>
            {state === 'copied' ? 'Link copied' : 'Share my soul card'}
          </span>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#F1E9D8" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true" style={{ flex: 'none' }}>
            <path d="M12 3v13M6 9l6-6 6 6M4 15v6h16v-6" />
          </svg>
        </span>
      </button>
      <div role="status" className={state === 'failed' ? undefined : 'sr-only'} style={state === 'failed' ? { marginTop: 14, padding: '10px 12px', border: '2px solid #17140F', background: '#FBF7EC', font: '500 14px/1.4 Barlow, sans-serif' } : undefined}>
        {state === 'copied' && 'Link copied'}
        {state === 'failed' && (
          <>
            Couldn&apos;t share or copy. Copy this link:{' '}
            <span style={{ display: 'block', marginTop: 4, font: '500 12px/1.4 var(--m)', overflowWrap: 'anywhere', userSelect: 'all' }}>{url}</span>
          </>
        )}
      </div>
      <a href={`/r/${token}/card`} download="my-football-soul.png" onClick={save} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 44, marginTop: 14, borderBottom: '2px dashed #17140F', color: '#17140F', textDecoration: 'none', font: '700 14px/1 var(--c)', letterSpacing: '0.14em', textTransform: 'uppercase' }}>
        <span>Save card</span>
        <span aria-hidden="true">↓</span>
      </a>
    </>
  )
}
