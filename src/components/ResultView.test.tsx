import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import sample from '@/lib/__fixtures__/profiles.sample.json'
import { validateProfiles } from '@/lib/profiles'
import type { SoulResult } from '@/lib/resultToken'
import { ResultView } from './ResultView'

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

  it.each(['playerId', 'legendId', 'teamId', 'styleId'] as const)('shows the picks-changed message when %s is gone', (field) => {
    render(<ResultView result={{ ...result, [field]: 'removed' }} profiles={profiles} token="tok" />)
    expect(screen.getByText(/This result's picks have changed\./)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Find your own football soul/ })).toHaveAttribute('href', '/')
    expect(screen.queryByText('The Joyful Rebel')).toBeNull()
  })

  it('shows a credited photo for the player and legend when there is one, and the shirt otherwise', () => {
    const photos = {
      'player-a': { file: '/people/player-a.webp', author: 'Jane Snapper', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0', source: 'https://commons.wikimedia.org/wiki/File:A.jpg' },
    }
    render(<ResultView result={result} profiles={profiles} token="tok" photos={photos} />)
    expect(screen.getByAltText('Sample Winger')).toHaveAttribute('src', expect.stringContaining('player-a.webp'))
    expect(screen.queryByAltText('Sample Legend One')).toBeNull()
    expect(screen.getByText(/Jane Snapper/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0')
    expect(screen.getByRole('link', { name: /Sample Winger/ })).toHaveAttribute('href', 'https://commons.wikimedia.org/wiki/File:A.jpg')
  })

  it('shows no photo credits when there are no photos', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.queryByText(/Photos:/)).toBeNull()
  })
})
