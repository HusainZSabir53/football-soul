'use client'

import { track } from '@vercel/analytics'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react'
import { GoalBurst, MatchReport } from './MatchReport'
import { Notice } from './Notice'
import { MicButton } from './MicButton'

type Msg = { role: 'ai' | 'user'; text: string; trait?: string; reask?: true; scripted?: true }
type Saved = { history: Msg[]; choices: string[] }

const MAX_CHARS = 500
const COUNTER_FROM = 400
const TOTAL_QUESTIONS = 12
// Gaffer may end the chat from this many answers on, so a slow reply is likely the final report.
const REPORT_AFTER = 8
const REPORT_DELAY_MS = 2500
const GOAL_MS = 1200

const SAVE_KEY = 'football-soul:chat'

export function loadChat(): Saved | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? 'null')
    if (Array.isArray(s?.history) && Array.isArray(s.choices) && s.history.at(-1)?.role === 'ai') return s
  } catch {}
  return null
}
function saveChat(s: Saved) {
  try {
    sessionStorage.setItem(SAVE_KEY, JSON.stringify(s))
  } catch {}
}
function clearChat() {
  try {
    sessionStorage.removeItem(SAVE_KEY)
  } catch {}
}

const NOTICES: Record<string, string> = {
  busy: 'The pitch is busy, try again in a minute',
  device_limit: "That's full time for today. Come back tomorrow.",
  ip_limit: "That's full time for today. Come back tomorrow.",
  budget: "That's full time for this month.",
  confused: 'I lost my train of thought, try that again',
  not_ready: "Gaffer's still setting up the dressing room. Come back in a bit.",
  daily_quota: "Gaffer's done for today. Come back tomorrow.",
}
const RETRYING_NOTICE = 'The pitch is busy, trying again in a moment…'
const AUTO_RETRY_MS = 5000
const GENERIC_NOTICE = 'Something went wrong on my side, try that again'
const RETRYABLE = new Set(['busy', 'confused', 'generic'])

const ticketNotch = { position: 'absolute', left: 38, width: 14, height: 14, borderRadius: '50%', background: '#E4D8BF' } as const

export function Chat({ onExit }: { onExit?: () => void }) {
  const router = useRouter()
  const [restored] = useState(loadChat)
  const [history, setHistory] = useState<Msg[]>(restored?.history ?? [])
  const [choices, setChoices] = useState<string[]>(restored?.choices ?? [])
  const [pending, setPending] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [draft, setDraft] = useState('')
  const [retrying, setRetrying] = useState(false)
  const [slow, setSlow] = useState(false)
  const [goal, setGoal] = useState(false)
  const busy = useRef(false)
  const autoRetried = useRef(false)
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const goalTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const alertRef = useRef<HTMLDivElement>(null)
  const lastAiRef = useRef<HTMLDivElement>(null)
  const firstChoiceRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const started = useRef(restored !== null)
  const mounted = useRef(false)
  const generation = useRef(0)

  async function turn(next: Msg[]) {
    if (busy.current) return
    busy.current = true
    const gen = ++generation.current
    const stale = () => !mounted.current || gen !== generation.current
    setPending(true)
    setErrorKey(null)
    setHistory(next)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: next }),
      })
      const data = await res.json().catch(() => ({}))
      if (stale()) return
      if (res.ok && data.kind === 'ask' && Array.isArray(data.choices)) {
        autoRetried.current = false
        const ai: Msg = { role: 'ai', text: data.text, trait: data.trait }
        const asked: Msg[] = [...next, data.reask === true ? { ...ai, reask: true } : data.scripted === true ? { ...ai, scripted: true } : ai]
        setHistory(asked)
        setChoices(data.choices)
        saveChat({ history: asked, choices: data.choices })
      } else if (res.ok && data.kind === 'result') {
        track('Chat completed', { mode: next.some((m) => m.scripted) ? 'quick-fire' : 'ai' })
        setChoices([])
        setDone(true)
        clearChat()
        setGoal(true)
        goalTimer.current = setTimeout(() => {
          if (mounted.current) router.replace(`/r/${data.token}`)
        }, GOAL_MS)
        return
      } else {
        setChoices([])
        const key = typeof data.error === 'string' && data.error in NOTICES ? data.error : 'generic'
        setErrorKey(key)
        if (key === 'busy' && !autoRetried.current) {
          autoRetried.current = true
          setRetrying(true)
          retryTimer.current = setTimeout(() => {
            setRetrying(false)
            void turn(next)
          }, AUTO_RETRY_MS)
        }
      }
    } catch {
      if (stale()) return
      setChoices([])
      setErrorKey('generic')
    }
    busy.current = false
    setPending(false)
  }

  useEffect(() => {
    mounted.current = true
    if (!started.current) {
      started.current = true
      void turn([])
    }
    return () => {
      mounted.current = false
    }
  })

  useEffect(
    () => () => {
      clearTimeout(retryTimer.current)
      clearTimeout(goalTimer.current)
    },
    [],
  )
  useEffect(() => {
    if (errorKey) alertRef.current?.scrollIntoView?.({ block: 'end' })
  }, [errorKey])

  const onBrowserBack = useEffectEvent(() => {
    clearChat()
    onExit?.()
  })
  // An extra history entry lets the browser's back gesture return to the cover instead of leaving the site.
  useEffect(() => {
    if (window.history.state?.chat !== 1) window.history.pushState({ chat: 1 }, '')
    const onPop = () => onBrowserBack()
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    if (pending || history.at(-1)?.role !== 'ai') return
    lastAiRef.current?.scrollIntoView?.({ block: 'start' })
    // Someone typing their answers keeps the keyboard open.
    if (document.activeElement === inputRef.current) return
    ;(firstChoiceRef.current ?? inputRef.current)?.focus()
  }, [history, pending])

  // A message Gaffer had to ask again after doesn't count as an answer.
  // Quick-fire questions come from a script that only understands the tap answers.
  const quick = history.at(-1)?.scripted === true
  const answered = history.filter((m) => m.role === 'user').length - history.filter((m) => m.reask).length
  const mayEnd = pending && !done && answered >= REPORT_AFTER
  useEffect(() => {
    if (!mayEnd) return
    const t = setTimeout(() => setSlow(true), REPORT_DELAY_MS)
    return () => {
      clearTimeout(t)
      setSlow(false)
    }
  }, [mayEnd])

  const leave = () => {
    clearChat()
    if (window.history.state?.chat === 1) window.history.back()
    onExit?.()
  }
  const restart = () => {
    clearTimeout(retryTimer.current)
    clearChat()
    setRetrying(false)
    autoRetried.current = false
    setChoices([])
    setDraft('')
    setDone(false)
    busy.current = false
    void turn([])
  }
  const send = (text: string, typed = false) => {
    const t = text.trim()
    if (!t || busy.current || errorKey !== null) return
    if (typed) setDraft('')
    setChoices([])
    autoRetried.current = false
    void turn([...history, { role: 'user', text: t }])
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    send(draft, true)
  }

  const step = Math.min(answered, TOTAL_QUESTIONS)
  const pct = done ? 100 : Math.round((step / TOTAL_QUESTIONS) * 100)
  const clock = Math.round((pct / 100) * 90)
  const lastAi = history.at(-1)?.role === 'ai' ? history.length - 1 : -1

  return (
    <div
      className={pending ? 'gaffer-thinking' : undefined}
      style={{ height: '100dvh', display: 'flex', flexDirection: 'column', background: '#F1E9D8', color: '#17140F', minHeight: 0 }}
    >
      <header style={{ flex: 'none', background: '#17140F', color: '#F1E9D8', padding: '6px 12px 12px 4px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, height: 48 }}>
          <button
            type="button"
            onClick={leave}
            aria-label="Back to start"
            style={{ width: 44, height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', border: 0, background: 'transparent' }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F1E9D8" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
              <path d="M20 12H5M11 5l-7 7 7 7" />
            </svg>
          </button>
          <h1 style={{ margin: 0, flex: 1, font: '900 34px/1 var(--d)', letterSpacing: '0.01em', textTransform: 'uppercase' }}>Team talk</h1>
          <button
            type="button"
            onClick={restart}
            disabled={done}
            style={{ opacity: done ? 0.5 : 1, height: 44, padding: '0 12px', border: '1.5px solid #F1E9D8', background: 'transparent', color: '#F1E9D8', font: '700 12px/1 var(--c)', letterSpacing: '0.14em', textTransform: 'uppercase' }}
          >
            Start over
          </button>
        </div>
        <div aria-hidden="true" className="chat-mini">
          <div style={{ height: '100%', background: '#FFD23F', width: `${pct}%`, transition: 'width 300ms' }} />
        </div>
        <div className="chat-meta" style={{ alignItems: 'stretch', gap: 12, paddingLeft: 12 }}>
          <div style={{ flex: 'none', width: 76, boxSizing: 'border-box', background: '#FFD23F', color: '#17140F', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '6px 0 5px', gap: 3 }}>
            <span style={{ font: '500 30px/1 var(--m)' }}>{clock}&apos;</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, font: '500 9px/1 var(--m)', letterSpacing: '0.1em' }}>
              <span className="live" aria-hidden="true" style={{ width: 6, height: 6, borderRadius: '50%', background: '#D7262E' }} />
              CLOCK
            </span>
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '2px 0' }}>
            <span style={{ font: '500 11px/1 var(--m)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              {done ? 'Full time' : `${answered} answered`}
            </span>
            <div style={{ position: 'relative', height: 12, border: '1.5px solid #F1E9D8' }}>
              <div style={{ height: '100%', background: '#FFD23F', width: `${pct}%`, transition: 'width 300ms' }} />
              {[25, 50, 75].map((p) => (
                <div key={p} aria-hidden="true" style={{ position: 'absolute', left: `${p}%`, top: 0, bottom: 0, width: 1.5, background: '#F1E9D8' }} />
              ))}
            </div>
            <div aria-hidden="true" style={{ display: 'flex', justifyContent: 'space-between', font: '400 9px/1 var(--m)', color: '#C9BFA8' }}>
              <span>0&apos;</span><span>23&apos;</span><span>45&apos;</span><span>68&apos;</span><span>90&apos;</span>
            </div>
          </div>
        </div>
      </header>

      <div
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column-reverse', padding: '18px 16px 12px', backgroundImage: 'repeating-linear-gradient(180deg, transparent 0, transparent 27px, #17140F18 27px, #17140F18 28px)' }}
      >
        <div role="log" aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {history.map((m, i) =>
            m.role === 'ai' ? (
              <div key={i} ref={i === lastAi ? lastAiRef : undefined} className="pop" style={{ alignSelf: 'flex-start', scrollMarginTop: 14, position: 'relative', maxWidth: '86%', boxSizing: 'border-box', background: '#FBF7EC', border: '1.5px solid #17140F', padding: '16px 14px 12px', font: '500 15px/1.45 Barlow, sans-serif', transform: 'rotate(-0.6deg)', boxShadow: '3px 3px 0 #17140F', marginTop: 8 }}>
                <span style={{ position: 'absolute', top: -11, left: 10, background: '#FBF7EC', border: '2px solid #D7262E', color: '#D7262E', padding: '3px 6px 2px', font: '700 11px/1 var(--c)', letterSpacing: '0.18em', transform: 'rotate(-3deg)' }}>GAFFER</span>
                <span aria-hidden="true" style={{ position: 'absolute', top: -9, right: 18, width: 44, height: 16, background: '#FFF3C4CC', transform: 'rotate(5deg)' }} />
                {m.text}
              </div>
            ) : (
              <div key={i} className="pop" style={{ alignSelf: 'flex-end', maxWidth: '78%', boxSizing: 'border-box', background: '#FFD23F', color: '#17140F', borderRadius: '2px 9px 3px 7px', padding: '9px 14px', font: '600 15px/1.35 Barlow, sans-serif', transform: 'rotate(1.2deg)' }}>
                {m.text}
              </div>
            ),
          )}
          {pending && !done && slow && mayEnd && <MatchReport />}
          {pending && !done && !(slow && mayEnd) && (
            <div role="status" className="pop" style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, background: '#FBF7EC', border: '1.5px solid #17140F', padding: '10px 12px', font: '500 12px/1 var(--m)', color: '#17140F', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
              <span className="live" aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: '#D7262E' }} />
              Gaffer is thinking…
            </div>
          )}
          {errorKey && (
            <div ref={alertRef} role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, border: '2px solid #D7262E', background: '#FBF7EC', padding: '10px 12px', font: '600 14px/1.3 Barlow, sans-serif', color: '#17140F' }}>
              <span>{retrying ? RETRYING_NOTICE : (NOTICES[errorKey] ?? GENERIC_NOTICE)}</span>
              {RETRYABLE.has(errorKey) && !retrying && (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void turn(history)}
                  style={{ flex: 'none', height: 44, padding: '0 12px', border: 0, background: '#D7262E', color: '#F1E9D8', font: '700 12px/1 var(--c)', letterSpacing: '0.14em', textTransform: 'uppercase' }}
                >
                  Try again
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div style={{ flex: 'none', maxHeight: '45dvh', overflowY: 'auto', background: '#E4D8BF', borderTop: '3px double #17140F' }}>
      <div style={{ padding: '12px 16px 12px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        {choices.map((label, i) => (
          <button
            key={`${i}:${label}`}
            ref={i === 0 ? firstChoiceRef : undefined}
            type="button"
            className="choice pop"
            disabled={pending}
            onClick={() => send(label)}
            style={{ position: 'relative', display: 'flex', alignItems: 'stretch', minHeight: 48, padding: 0, border: '2px solid #17140F', background: '#FBF7EC', color: '#17140F', font: '600 15px/1.25 Barlow, sans-serif', textAlign: 'left' }}
          >
            <span aria-hidden="true" style={{ ...ticketNotch, top: -9 }} />
            <span aria-hidden="true" style={{ ...ticketNotch, bottom: -9 }} />
            <span aria-hidden="true" style={{ width: 46, flex: 'none', boxSizing: 'border-box', borderRight: '2px dashed #17140F', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ width: 26, height: 26, borderRadius: '50%', background: '#17140F', color: '#F1E9D8', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '700 15px/1 var(--c)' }}>
                {'ABCD'[i]}
              </span>
            </span>
            <span style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '8px 12px' }}>{label}</span>
          </button>
        ))}
        {!quick && <form onSubmit={onSubmit} style={{ display: 'flex', alignItems: 'flex-end', gap: 8, marginTop: 2 }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
            <label htmlFor="own-words" style={{ font: '700 11px/1 var(--c)', letterSpacing: '0.16em', textTransform: 'uppercase' }}>
              Or write it in, in your own words
            </label>
            <input
              ref={inputRef}
              id="own-words"
              type="text"
              placeholder="Type here…"
              maxLength={MAX_CHARS}
              value={draft}
              readOnly={pending || errorKey !== null}
              onChange={(e) => setDraft(e.target.value)}
              style={{ height: 44, boxSizing: 'border-box', padding: '0 2px', border: 0, borderBottom: '2px solid #17140F', borderRadius: 0, background: 'transparent', color: '#17140F', font: '500 16px Barlow, sans-serif' }}
            />
            {draft.length > COUNTER_FROM && (
              <span style={{ alignSelf: 'flex-end', marginTop: 4, font: '500 10px/1 var(--m)', color: draft.length >= MAX_CHARS ? '#D7262E' : '#5E584C' }}>
                {draft.length}/{MAX_CHARS}
              </span>
            )}
          </div>
          <MicButton value={draft} onChange={setDraft} disabled={pending || errorKey !== null} />
          <button
            type="submit"
            aria-label="Send"
            disabled={pending || errorKey !== null || draft.trim() === ''}
            style={{ width: 44, height: 44, border: 0, background: '#17140F', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFD23F" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
              <path d="M4 12h15M13 5l7 7-7 7" />
            </svg>
          </button>
        </form>}
        <Notice />
      </div>
      </div>
      {goal && <GoalBurst />}
    </div>
  )
}
