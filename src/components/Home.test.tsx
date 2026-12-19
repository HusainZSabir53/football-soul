import { fireEvent, render, screen } from '@testing-library/react'
import { Activity } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { Home } from './Home'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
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
