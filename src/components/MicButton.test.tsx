import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { MicButton } from './MicButton'

class FakeRecognition {
  static last: FakeRecognition
  lang = ''
  interimResults = false
  onresult: ((e: unknown) => void) | null = null
  onerror: ((e: { error: string }) => void) | null = null
  onend: (() => void) | null = null
  start = vi.fn()
  stop = vi.fn(() => this.onend?.())
  abort = vi.fn()
  constructor() {
    FakeRecognition.last = this
  }
  say(...parts: string[]) {
    const results = parts.map((t) => Object.assign([{ transcript: t }], { isFinal: true }))
    this.onresult?.({ resultIndex: 0, results })
  }
}

function Harness({ start = '' }: { start?: string }) {
  const [value, setValue] = useState(start)
  return (
    <>
      <MicButton value={value} onChange={setValue} />
      <output>{value}</output>
    </>
  )
}

afterEach(() => vi.unstubAllGlobals())

it('shows nothing where the browser has no speech recognition', () => {
  render(<Harness />)
  expect(screen.queryByRole('button', { name: /speak/i })).toBeNull()
})

it('listens in Indian English and puts what was said after the typed text', () => {
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
  render(<Harness start="Honestly" />)
  fireEvent.click(screen.getByRole('button', { name: /speak your answer/i }))
  const rec = FakeRecognition.last
  expect(rec.start).toHaveBeenCalled()
  expect(rec.lang).toBe('en-IN')
  expect(screen.getByRole('button', { name: /stop listening/i })).toBeInTheDocument()
  act(() => rec.say('I would ', 'shoot first'))
  expect(screen.getByText('Listening…')).toBeInTheDocument()
  expect(screen.getByText('Honestly I would shoot first')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /stop listening/i }))
  expect(rec.stop).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: /speak your answer/i })).toBeInTheDocument()
})

it('says how to allow the mic when the browser blocks it', () => {
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
  render(<Harness />)
  fireEvent.click(screen.getByRole('button', { name: /speak your answer/i }))
  act(() => {
    FakeRecognition.last.onerror?.({ error: 'not-allowed' })
    FakeRecognition.last.onend?.()
  })
  expect(screen.getByText(/allow the microphone/i)).toBeInTheDocument()
})

it('is off while disabled', () => {
  vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
  render(<MicButton value="" onChange={() => {}} disabled />)
  expect(screen.getByRole('button', { name: /speak your answer/i })).toBeDisabled()
})
