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

  it('shows the owner their own page: share, save, and take it again', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" mine />)
    expect(screen.getByText('Your football soul')).toBeInTheDocument()
    expect(screen.getByText('Your sticker album')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'YOUR ALBUM' })).toBeInTheDocument()
    expect(screen.getByText('Your team')).toBeInTheDocument()
    expect(screen.getByText('Your style')).toBeInTheDocument()
    expect(screen.getByText('GAFFER, YOUR FOOTBALL-MAD MATE')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Share my soul card/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Save card/i })).toHaveAttribute('href', '/r/tok/card')
    expect(screen.getByRole('link', { name: /Take it again/i })).toHaveAttribute('href', '/')
    expect(screen.queryByRole('link', { name: /Find your football soul/i })).toBeNull()
  })

  it('talks about "them" to a visitor and sends them to the quiz instead of sharing', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.getByText('Their football soul')).toBeInTheDocument()
    expect(screen.getByText('Their sticker album')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'THEIR ALBUM' })).toBeInTheDocument()
    expect(screen.getByText('Their team')).toBeInTheDocument()
    expect(screen.getByText('Their style')).toBeInTheDocument()
    expect(screen.getByText('GAFFER, THEIR FOOTBALL-MAD MATE')).toBeInTheDocument()
    expect(screen.queryByText(/^Your\b|\bmy\b/i)).toBeNull()
    const ctas = screen.getAllByRole('link', { name: /Find your football soul/i })
    expect(ctas).toHaveLength(2)
    for (const a of ctas) expect(a).toHaveAttribute('href', '/')
    // The first one sits right under the sticker, before the why.
    expect(ctas[0].compareDocumentPosition(screen.getByText(result.why)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Share/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /Save card/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /Take it again/i })).toBeNull()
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

  it('links Watch this first to a YouTube search for the team and its classic match', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    const team = profiles.find((p) => p.id === result.teamId)!
    const link = screen.getByRole('link', { name: /Watch this first/ })
    const url = new URL(link.getAttribute('href')!)
    expect(url.origin + url.pathname).toBe('https://www.youtube.com/results')
    expect(url.searchParams.get('search_query')).toBe(`${team.name} ${team.follow!.classicMatch} highlights`)
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('shows no photo credits when there are no photos', () => {
    render(<ResultView result={result} profiles={profiles} token="tok" />)
    expect(screen.queryByText(/Images:/)).toBeNull()
  })

  it('shows a credited crest for the team, with the trademark note', () => {
    const teamId = result.teamId
    const photos = {
      [teamId]: { file: `/crests/${teamId}.png`, author: 'Club', licence: 'Public domain', licenceUrl: '', source: 'https://commons.wikimedia.org/wiki/File:C.svg' },
    }
    render(<ResultView result={result} profiles={profiles} token="tok" photos={photos} />)
    const team = profiles.find((p) => p.id === teamId)!
    expect(screen.getByAltText(`${team.name} crest`)).toHaveAttribute('src', `/crests/${teamId}.png`)
    expect(screen.getByText(/Club crests are trademarks of their clubs/)).toBeInTheDocument()
  })
})
