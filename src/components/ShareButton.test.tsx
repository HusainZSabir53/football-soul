import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ShareButton } from './ShareButton'

const text = "My football soul is The Joyful Rebel. What's yours?"
const tap = () => fireEvent.click(screen.getByRole('button', { name: /share my soul card/i }))

// The card is prefetched on mount; wait for the File to be stored before tapping.
async function mount(navigatorStub: object) {
  const fetchCard = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['png'], { type: 'image/png' }) })
  vi.stubGlobal('fetch', fetchCard)
  vi.stubGlobal('navigator', navigatorStub)
  render(<ShareButton token="tok" soul="The Joyful Rebel" />)
  await waitFor(() => expect(fetchCard).toHaveBeenCalledWith('/r/tok/opengraph-image'))
  await act(async () => {})
}

describe('ShareButton', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('shares the card image with text and url when files can be shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    await mount({ share, canShare: () => true })
    tap()
    const arg = share.mock.calls[0][0]
    expect(arg.files).toHaveLength(1)
    expect(arg.files[0]).toMatchObject({ name: 'football-soul.png', type: 'image/png' })
    expect(arg).toMatchObject({ text, url: window.location.href })
  })

  it('shares text and url when files cannot be shared', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    await mount({ share, canShare: () => false })
    tap()
    expect(share).toHaveBeenCalledWith({ text, url: window.location.href })
  })

  it('shares text and url without waiting when the card is not ready', () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
    vi.stubGlobal('navigator', { share, canShare: () => true })
    render(<ShareButton token="tok" soul="The Joyful Rebel" />)
    tap()
    expect(share).toHaveBeenCalledWith({ text, url: window.location.href })
  })

  it('copies the text and link when sharing is not available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    await mount({ clipboard: { writeText } })
    tap()
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(`${text} ${window.location.href}`)
  })

  it('stays silent when the share sheet is dismissed', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('dismissed', 'AbortError'))
    const writeText = vi.fn()
    await mount({ share, clipboard: { writeText } })
    tap()
    await act(async () => {})
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.queryByText('Link copied')).not.toBeInTheDocument()
  })

  it('copies the link when sharing fails for another reason', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    await mount({ share, clipboard: { writeText } })
    tap()
    expect(await screen.findByText('Link copied')).toBeInTheDocument()
    expect(writeText).toHaveBeenCalledWith(`${text} ${window.location.href}`)
  })
})
