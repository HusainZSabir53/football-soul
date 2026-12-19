'use client'

import { useEffect, useRef, useState } from 'react'

type Recognition = {
  lang: string
  interimResults: boolean
  continuous?: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}
type RecognitionCtor = new () => Recognition

const MAX_CHARS = 500

function recognitionCtor(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export function MicButton({ value, onChange, disabled = false }: { value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [supported, setSupported] = useState(false)
  const [listening, setListening] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const rec = useRef<Recognition | null>(null)

  // Checked after mount: the server render can't know the browser.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setSupported(!!recognitionCtor()), [])
  useEffect(() => () => rec.current?.abort(), [])
  useEffect(() => {
    if (disabled) rec.current?.stop()
  }, [disabled])

  if (!supported) return null

  const start = () => {
    const Ctor = recognitionCtor()
    if (!Ctor) return
    const base = value.trim()
    const r = new Ctor()
    r.lang = 'en-IN'
    r.interimResults = true
    r.onresult = (e) => {
      const said = Array.from(e.results, (res) => res[0].transcript).join('').trim()
      onChange([base, said].filter(Boolean).join(' ').slice(0, MAX_CHARS))
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setBlocked(true)
    }
    r.onend = () => {
      setListening(false)
      rec.current = null
    }
    rec.current = r
    setBlocked(false)
    setListening(true)
    r.start()
  }

  return (
    <span style={{ position: 'relative', flex: 'none', display: 'flex' }}>
      <button
        type="button"
        aria-label={listening ? 'Stop listening' : 'Speak your answer'}
        aria-pressed={listening}
        disabled={disabled}
        onClick={() => (listening ? rec.current?.stop() : start())}
        style={{ width: 44, height: 44, border: '2px solid #17140F', background: listening ? '#D7262E' : '#FBF7EC', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={listening ? '#F1E9D8' : '#17140F'} strokeWidth="2.4" strokeLinecap="square" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />
        </svg>
      </button>
      <span role="status" style={{ position: 'absolute', right: 0, bottom: 52, width: 180, font: '600 12px/1.3 Barlow, sans-serif', color: '#17140F', textAlign: 'right' }}>
        {blocked ? 'Allow the microphone in your browser settings to speak your answer.' : listening ? 'Listening…' : ''}
      </span>
    </span>
  )
}
