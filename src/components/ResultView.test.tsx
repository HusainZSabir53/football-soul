import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import sample from '@/lib/__fixtures__/profiles.sample.json'
import { validateProfiles } from '@/lib/profiles'
import type { SoulResult } from '@/lib/resultToken'
import { ResultView } from './ResultView'
import { ShareButton } from './ShareButton'

const profiles = validateProfiles(sample)
const result: SoulResult = {
  soul: 'The Joyful Rebel',
  playerId: 'player-a',
  legendId: 'legend-a',
  teamId: 'team-a',
  styleId: 'style-a',
  why: 'You play with your heart and love a bit of chaos.',
}

describe('ResultView', () => {
  it('shows the soul, picks and why', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/The\s*Joyful\s*Rebel/i)
    expect(screen.getByText('Sample Winger')).toBeInTheDocument()
    expect(screen.getByText('Sample FC · Sample League')).toBeInTheDocument()
    expect(screen.getByText('Sample Legend One')).toBeInTheDocument()
    expect(screen.getByText('Sample Press')).toBeInTheDocument()
    expect(screen.getByText(result.why)).toBeInTheDocument()
    expect(screen.getAllByText('Sample FC').length).toBeGreaterThan(0)
  })

  it('shows the style art for the matched style', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.getByAltText(/Sample Press/)).toHaveAttribute('src', expect.stringContaining('style-a.svg'))
  })

  it('shows the start-following block with 3 facts and the classic match', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.getByRole('heading', { name: /Start following\s*Sample FC/i })).toBeInTheDocument()
    expect(screen.getByText(/Sample FC fact one/)).toBeInTheDocument()
    expect(screen.getByText(/Sample FC fact two/)).toBeInTheDocument()
    expect(screen.getByText(/Sample FC fact three/)).toBeInTheDocument()
    expect(screen.getByText('Sample FC classic match')).toBeInTheDocument()
  })

  it('links to the start page for a new run', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.getByRole('link', { name: /Take it again/i })).toHaveAttribute('href', '/')
  })

  it('links the 9:16 card image for this token', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.getByRole('link', { name: /Save card/i })).toHaveAttribute('href', '/r/tok/opengraph-image')
  })

  it.each(['playerId', 'legendId', 'teamId', 'styleId'] as const)('shows the expired message when %s is gone', (field) => {
    render(<ResultView result={{ ...result, [field]: 'removed' }} profiles={profiles} token="tok" />)
    expect(screen.getByText(/This result has expired\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Find your own football soul/ })).toHaveAttribute('href', '/')
    expect(screen.queryByText('The Joyful Rebel')).toBeNull()
  })
})

describe('ShareButton', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('uses the native share sheet with the page url', () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { share })
    render(<ShareButton />)
    fireEvent.click(screen.getByRole('button', { name: /share my soul card/i }))
    expect(share).toHaveBeenCalledWith({ url: window.location.href })
  })

  it('copies the link when sharing is not available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    render(<ShareButton />)
    fireEvent.click(screen.getByRole('button', { name: /share my soul card/i }))
    expect(writeText).toHaveBeenCalledWith(window.location.href)
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
  })
})
