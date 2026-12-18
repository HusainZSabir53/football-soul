'use client'

import { useEffect, useRef, useState } from 'react'

export function ShareButton({ token, soul }: { token: string; soul: string }) {
  const [copied, setCopied] = useState(false)
  const card = useRef<File | null>(null)

  // Fetched up front: iOS Safari rejects share() if an await sits between the tap and the call.
  useEffect(() => {
    let live = true
    fetch(`/r/${token}/opengraph-image`)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => {
        if (live) card.current = new File([b], 'football-soul.png', { type: 'image/png' })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [token])

  async function share() {
    const url = window.location.href
    const text = `My football soul is ${soul}. What's yours?`
    const file = card.current
    const data = file && navigator.canShare?.({ files: [file] }) ? { files: [file], text, url } : { text, url }
    try {
      if (typeof navigator.share !== 'function') throw new Error('no share sheet')
      await navigator.share(data)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(`${text} ${url}`)
        setCopied(true)
      } catch {
        // nothing left to try
      }
    }
  }

  const notch = { position: 'absolute', left: 53, width: 20, height: 20, borderRadius: '50%', background: '#F1E9D8' } as const
  return (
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
          {copied ? 'Link copied' : 'Share my soul card'}
        </span>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#F1E9D8" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true" style={{ flex: 'none' }}>
          <path d="M12 3v13M6 9l6-6 6 6M4 15v6h16v-6" />
        </svg>
      </span>
    </button>
  )
}
