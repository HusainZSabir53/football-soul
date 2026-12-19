import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ShareButton } from './ShareButton'

const text = "My football soul is The Joyful Rebel. What's yours?"
const tap = () => fireEvent.click(screen.getByRole('button', { name: /share my soul card/i }))
const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15'
const iPad = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'

// The card is prefetched on mount; wait for the File to be stored before tapping.
async function mount(navigatorStub: object) {
  const fetchCard = vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['png'], { type: 'image/png' }) })
  vi.stubGlobal('fetch', fetchCard)
  vi.stubGlobal('navigator', { userAgent: 'jsdom', maxTouchPoints: 0, ...navigatorStub })
  render(<ShareButton token="tok" soul="The Joyful Rebel" />)
  await waitFor(() => expect(fetchCard).toHaveBeenCalledWith('/r/tok/card'))
  await act(async () => {})
}

describe('ShareButton', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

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

  it('copies the text and link when sharing is not available, announces it and resets after 3 seconds', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    await mount({ clipboard: { writeText } })
    vi.useFakeTimers()
    tap()
    await act(async () => {})
    expect(screen.getByRole('status')).toHaveTextContent('Link copied')
    expect(screen.getByRole('button')).toHaveTextContent('Link copied')
    expect(writeText).toHaveBeenCalledWith(`${text} ${window.location.href}`)
    await act(async () => vi.advanceTimersByTime(3000))
    expect(screen.getByRole('status')).toHaveTextContent('')
    expect(screen.getByRole('button')).toHaveTextContent(/share my soul card/i)
  })

  it('stays silent when the share sheet is dismissed', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('dismissed', 'AbortError'))
    const writeText = vi.fn()
    await mount({ share, clipboard: { writeText } })
    tap()
    await act(async () => {})
    expect(writeText).not.toHaveBeenCalled()
    expect(screen.getByRole('status')).toHaveTextContent('')
  })

  it('copies the link when sharing fails for another reason', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    await mount({ share, clipboard: { writeText } })
    tap()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Link copied'))
    expect(writeText).toHaveBeenCalledWith(`${text} ${window.location.href}`)
  })

  it('shows the link to copy by hand when share and clipboard both fail', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'))
    const writeText = vi.fn().mockRejectedValue(new Error('blocked'))
    await mount({ share, clipboard: { writeText } })
    tap()
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Copy this link/))
    expect(screen.getByRole('status')).toHaveTextContent(window.location.href)
    expect(screen.getByRole('status')).not.toHaveClass('sr-only')
  })

  it('links Save card to the 9:16 card', async () => {
    await mount({})
    expect(screen.getByRole('link', { name: /Save card/i })).toHaveAttribute('href', '/r/tok/card')
    expect(screen.getByRole('link', { name: /Save card/i })).toHaveAttribute('download')
  })

  it.each([['iPhone', iPhone, 0], ['iPad', iPad, 5]])('opens the share sheet with the card file on Save card on an %s', async (_, userAgent, maxTouchPoints) => {
    const share = vi.fn().mockResolvedValue(undefined)
    await mount({ share, canShare: () => true, userAgent, maxTouchPoints })
    const link = screen.getByRole('link', { name: /Save card/i })
    expect(fireEvent.click(link)).toBe(false)
    expect(share).toHaveBeenCalledWith({ files: [expect.objectContaining({ name: 'football-soul.png' })] })
  })

  it('keeps the download link on Save card off iOS', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    await mount({ share, canShare: () => true, userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 })
    expect(fireEvent.click(screen.getByRole('link', { name: /Save card/i }))).toBe(true)
    expect(share).not.toHaveBeenCalled()
  })
})
