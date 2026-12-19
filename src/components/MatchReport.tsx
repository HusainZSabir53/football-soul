'use client'

import { useEffect, useRef, useState } from 'react'

export const TICKER = [
  'Checking the replays…',
  'Weighing up your answers…',
  'Picking your player…',
  'Finding your legend twin…',
  'Choosing your club…',
  'Drawing up your tactics…',
  'Printing your sticker…',
]
export const TICKER_MS = 2500

export function MatchReport() {
  const [line, setLine] = useState(0)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.scrollIntoView?.({ block: 'start' })
    const id = setInterval(() => setLine((l) => (l + 1) % TICKER.length), TICKER_MS)
    return () => clearInterval(id)
  }, [])

  return (
    <div ref={ref} role="status" className="pop" style={{ alignSelf: 'stretch', background: '#FBF7EC', border: '2px solid #17140F', boxShadow: '4px 4px 0 #17140F', marginTop: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', background: '#17140F', color: '#F1E9D8', padding: '7px 10px 6px', font: '500 10px/1 var(--m)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
        <span>Full-time match report</span>
        <span aria-hidden="true">Press box</span>
      </div>
      <div style={{ padding: '12px 12px 10px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, font: '900 34px/0.9 var(--d)', textTransform: 'uppercase', letterSpacing: '0.005em' }}>
          Final whistle. <span style={{ color: '#D7262E' }}>The report&apos;s being filed</span>
        </h2>
        <div aria-hidden="true" className="mr-pitch">
          <div className="mr-net" />
          <div className="mr-ball" />
        </div>
        <p style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8, borderTop: '1.5px solid #17140F', borderBottom: '1.5px solid #17140F', padding: '8px 0', font: '500 13px/1.2 var(--m)', letterSpacing: '0.04em' }}>
          <span className="live" aria-hidden="true" style={{ flex: 'none', width: 8, height: 8, borderRadius: '50%', background: '#D7262E' }} />
          <span aria-hidden="true" style={{ flex: 'none', background: '#FFD23F', padding: '2px 4px 1px' }}>90+{line + 1}&apos;</span>
          <span key={line} className="pop">{TICKER[line]}</span>
        </p>
        <p style={{ margin: 0, font: '500 12px/1.3 Barlow, sans-serif', color: '#5e584c' }}>Gaffer is writing it up. This can take up to a minute.</p>
      </div>
    </div>
  )
}

export function GoalBurst() {
  return (
    <div role="status" className="goal-burst">
      <span className="goal-word">Goal!</span>
      <span style={{ position: 'relative', font: '700 16px/1 var(--c)', letterSpacing: '0.2em', textTransform: 'uppercase' }}>Your report is in</span>
    </div>
  )
}
