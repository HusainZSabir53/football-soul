import { fireEvent, render, screen } from '@testing-library/react'
import { Activity } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Home } from './Home'

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }))

beforeEach(() => {
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
})

it('opens straight into a saved chat after a reload', () => {
  sessionStorage.setItem('football-soul:chat', JSON.stringify({ history: [{ role: 'ai', text: 'Saved Q' }], choices: ['Yes', 'No'] }))
  render(<Home />)
  expect(screen.getByText('Saved Q')).toBeInTheDocument()
  expect(fetch).not.toHaveBeenCalled()
})

// Next hides a page in <Activity> when you leave it and shows the same state when you come back.
it('shows the cover again after the page was hidden mid-chat, so "Take it again" starts fresh', async () => {
  const { rerender } = render(<Activity mode="visible"><Home /></Activity>)
  fireEvent.click(screen.getByRole('button', { name: /kick off/i }))
  expect(await screen.findByText('Team talk')).toBeInTheDocument()

  rerender(<Activity mode="hidden"><Home /></Activity>)
  rerender(<Activity mode="visible"><Home /></Activity>)

  expect(screen.queryByText('Team talk')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: /kick off/i })).toBeInTheDocument()
})
