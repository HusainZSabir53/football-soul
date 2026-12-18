import { describe, expect, it } from 'vitest'
import { fitName, kitNumber, LINE_HEIGHT, soulLines } from './picks'

describe('soulLines', () => {
  it('splits "The Show-Stopper" into The / Show- / Stopper, The smallest and the last word biggest', () => {
    const lines = soulLines('The Show-Stopper', 300)
    expect(lines.map((l) => l.text)).toEqual(['The', 'Show-', 'Stopper'])
    expect(lines[0].size).toBeLessThan(lines[1].size)
    expect(lines[1].size).toBeLessThan(lines[2].size)
  })

  it('shrinks all lines together so a long soul fits maxHeight', () => {
    const soul = 'The Joyful Rebel Of The Left Wing'
    const lines = soulLines(soul, 310, 1.2, 200)
    expect(lines.reduce((h, l) => h + l.size * LINE_HEIGHT, 0)).toBeLessThanOrEqual(200)
    expect(soulLines('The Show-Stopper', 310, 1.2, 220)).toEqual(soulLines('The Show-Stopper', 310, 1.2))
  })

  it('packs a soul of 5+ words into lines of about 12 characters', () => {
    const lines = soulLines('The Joyful Rebel Of The Left Wing', 310, 1.2, 200)
    expect(lines.map((l) => l.text)).toEqual(['The Joyful', 'Rebel Of The', 'Left Wing'])
    expect(soulLines('The Quiet Show-Stopper Of Spain', 310).map((l) => l.text)).toEqual(['The Quiet', 'Show-Stopper', 'Of Spain'])
  })

  it('shrinks a long word so it fits the width', () => {
    const [line] = soulLines('Unconditionally', 300)
    expect(line.size * line.text.length * 0.5).toBeLessThanOrEqual(300)
  })
})

describe('fitName', () => {
  it('fits the longest word and never exceeds max', () => {
    expect(fitName('Mo Salah', 1000, 33)).toBe(33)
    expect(fitName('Liverpool', 90, 31)).toBe(20)
    expect(fitName('WWWW', 100, 99)).toBe(31)
  })
})

describe('kitNumber', () => {
  it('is stable and between 1 and 99', () => {
    expect(kitNumber('The Show-Stopper')).toBe(kitNumber('The Show-Stopper'))
    for (const s of ['a', 'The Joyful Rebel', 'zzzzzzzzzzzzzzzzzzz']) {
      expect(kitNumber(s)).toBeGreaterThanOrEqual(1)
      expect(kitNumber(s)).toBeLessThanOrEqual(99)
    }
  })
})
