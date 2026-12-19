import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chat } from './Chat'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

const ask = (text: string, choices: string[], trait = 'heart_head') => ({ kind: 'ask', text, choices, trait })
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

let fetchMock: ReturnType<typeof vi.fn>
const sentBody = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body)

beforeEach(() => {
  push.mockReset()
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})

describe('Chat', () => {
  it('posts an empty history on load and shows the AI text and choices', async () => {
    fetchMock.mockReturnValueOnce(json(ask('Right, warm-up.', ['All in', 'Stay calm'])))
    render(<Chat />)
    expect(await screen.findByText('Right, warm-up.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /All in/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Stay calm/ })).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/chat')
    expect(sentBody(0)).toEqual({ history: [] })
  })

  it('sends a tapped choice as a user message', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(json(ask('Q2', ['Stay', 'Go'])))
    render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
    expect(await screen.findByText('Q2')).toBeInTheDocument()
    expect(sentBody(1)).toEqual({
      history: [
        { role: 'ai', text: 'Q1', trait: 'heart_head' },
        { role: 'user', text: 'All in' },
      ],
    })
  })

  it('sends typed words as a user message', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
      .mockReturnValueOnce(json(ask('Q2', ['A', 'B'])))
    render(<Chat />)
    await screen.findByText('Q1')
    fireEvent.change(screen.getByLabelText(/own words/i), { target: { value: 'my own answer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByText('Q2')
    expect(sentBody(1).history[1]).toEqual({ role: 'user', text: 'my own answer' })
  })

  it('disables the buttons while a request is pending, so a double tap sends once', async () => {
    let resolve!: (r: Response) => void
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)))
    render(<Chat />)
    const choice = await screen.findByRole('button', { name: /All in/ })
    fireEvent.click(choice)
    fireEvent.click(choice)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('button', { name: /Stay calm/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled()
    resolve(new Response(JSON.stringify(ask('Q2', ['A', 'B']))))
    await screen.findByText('Q2')
  })

  it('puts the whistle cursor class on the chat while a request is pending', async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}))
    const { container } = render(<Chat />)
    expect(container.querySelector('.gaffer-thinking')).not.toBeNull()
  })

  it('stops the input at 500 characters', async () => {
    fetchMock.mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
    render(<Chat />)
    await screen.findByText('Q1')
    expect(screen.getByLabelText(/own words/i)).toHaveAttribute('maxlength', '500')
  })

  it('shows the busy notice while it waits to retry, and keeps the chat', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(json({ error: 'busy' }, 429))
    render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
    expect(await screen.findByText('The pitch is busy, trying again in a moment…')).toBeInTheDocument()
    expect(screen.getByText('Q1')).toBeInTheDocument()
    expect(screen.getByText('All in')).toBeInTheDocument()
  })

  it.each([
    ['device_limit', 429, "That's full time for today. Come back tomorrow."],
    ['ip_limit', 429, "That's full time for today. Come back tomorrow."],
    ['budget', 503, "That's full time for this month."],
  ])('shows full time for %s', async (error, status, notice) => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(json({ error }, status))
    render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
    expect(await screen.findByText(notice)).toBeInTheDocument()
  })

  it('shows the confused notice with a retry button that resends the same history', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(json({ error: 'confused' }, 502))
      .mockReturnValueOnce(json(ask('Q2', ['A', 'B'])))
    render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
    expect(await screen.findByText('I lost my train of thought, try that again')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('Q2')).toBeInTheDocument()
    expect(sentBody(2)).toEqual(sentBody(1))
    expect(screen.queryByText('I lost my train of thought, try that again')).toBeNull()
  })

  it('shows a generic notice with retry when the request fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
    render(<Chat />)
    expect(await screen.findByText('Something went wrong on my side, try that again')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('Q1')).toBeInTheDocument()
  })

  it('goes to the result page when the API returns a result', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(json({ kind: 'result', token: 'abc.def' }))
    render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/r/abc.def'))
  })

  it('shows the no-sign-up notice', async () => {
    fetchMock.mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
    render(<Chat />)
    expect(
      await screen.findByText("No sign-up. We don't ask who you are. Chats are kept anonymously to improve the game."),
    ).toBeInTheDocument()
  })

  it('starts over while Gaffer is thinking, and drops the reply that was in flight', async () => {
    let resolveOld!: (r: Response) => void
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(new Promise<Response>((r) => (resolveOld = r)))
      .mockReturnValueOnce(json(ask('Fresh Q1', ['Yes', 'No'])))
    render(<Chat />)
    fireEvent.change(await screen.findByPlaceholderText(/type here/i), { target: { value: 'half typed' } })
    fireEvent.click(screen.getByRole('button', { name: /All in/ }))
    fireEvent.change(screen.getByPlaceholderText(/type here/i), { target: { value: 'half typed' } })

    const startOver = screen.getByRole('button', { name: /start over/i })
    expect(startOver).toBeEnabled()
    fireEvent.click(startOver)
    expect(await screen.findByText('Fresh Q1')).toBeInTheDocument()
    expect(sentBody(2)).toEqual({ history: [] })
    expect(screen.getByPlaceholderText(/type here/i)).toHaveValue('')

    await act(async () => resolveOld(new Response(JSON.stringify(ask('Old Q2', ['A', 'B'])))))
    expect(screen.queryByText('Old Q2')).not.toBeInTheDocument()
    expect(screen.getByText('Fresh Q1')).toBeInTheDocument()
    expect(screen.queryByText('All in')).not.toBeInTheDocument()
  })

  it('does not navigate when the result arrives after Back unmounted the chat', async () => {
    let resolve!: (r: Response) => void
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)))
    const { unmount } = render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
    unmount()
    await act(async () => resolve(new Response(JSON.stringify({ kind: 'result', token: 'abc.def' }))))
    expect(push).not.toHaveBeenCalled()
  })

  it('shows its own message without Try again for not_ready', async () => {
    fetchMock.mockReturnValueOnce(json({ error: 'not_ready' }, 503))
    render(<Chat />)
    expect(await screen.findByText("Gaffer's still setting up the dressing room. Come back in a bit.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
  })

  it('shows its own message without Try again for daily_quota', async () => {
    fetchMock.mockReturnValueOnce(json({ error: 'daily_quota' }, 503))
    render(<Chat />)
    expect(await screen.findByText("Gaffer's done for today. Come back tomorrow.")).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
  })

  it('shows Gaffer is thinking while a request is pending', async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}))
    render(<Chat />)
    expect(screen.getByRole('status')).toHaveTextContent('Gaffer is thinking…')
  })

  describe('busy', () => {
    beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
    afterEach(() => vi.useRealTimers())

    it('retries once by itself after 5 seconds, then offers Try again', async () => {
      fetchMock
        .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
        .mockReturnValueOnce(json({ error: 'busy' }, 429))
        .mockReturnValueOnce(json({ error: 'busy' }, 429))
        .mockReturnValueOnce(json(ask('Q2', ['A', 'B'])))
      render(<Chat />)
      fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
      expect(await screen.findByText('The pitch is busy, trying again in a moment…')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /try again/i })).toBeNull()
      expect(fetchMock).toHaveBeenCalledTimes(2)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000)
      })
      expect(fetchMock).toHaveBeenCalledTimes(3)
      expect(sentBody(2)).toEqual(sentBody(1))
      expect(await screen.findByText('The pitch is busy, try again in a minute')).toBeInTheDocument()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10000)
      })
      expect(fetchMock).toHaveBeenCalledTimes(3)
      fireEvent.click(screen.getByRole('button', { name: /try again/i }))
      expect(await screen.findByText('Q2')).toBeInTheDocument()
    })

    it('shows the answer when the automatic retry works', async () => {
      fetchMock
        .mockReturnValueOnce(json({ error: 'busy' }, 429))
        .mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
      render(<Chat />)
      await screen.findByText('The pitch is busy, trying again in a moment…')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5000)
      })
      expect(await screen.findByText('Q1')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).toBeNull()
    })
  })

  it('makes Try again at least 44px tall', async () => {
    fetchMock.mockReturnValueOnce(json({ error: 'confused' }, 502))
    render(<Chat />)
    expect(await screen.findByRole('button', { name: /try again/i })).toHaveStyle({ height: '44px' })
  })

  it('hides the old choices as soon as an answer is sent, and keeps a half-typed draft', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(new Promise(() => {}))
    render(<Chat />)
    fireEvent.change(await screen.findByPlaceholderText(/type here/i), { target: { value: 'half typed' } })
    fireEvent.click(screen.getByRole('button', { name: /Stay calm/ }))
    expect(screen.queryByRole('button', { name: /All in/ })).toBeNull()
    expect(screen.getByPlaceholderText(/type here/i)).toHaveValue('half typed')
  })

  it('disables Start over once the result is on its way', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(json({ kind: 'result', token: 'abc.def' }))
    render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
    await waitFor(() => expect(push).toHaveBeenCalledWith('/r/abc.def'))
    expect(screen.getByRole('button', { name: /start over/i })).toBeDisabled()
  })

  it('treats a question without choices as an error instead of crashing', async () => {
    fetchMock.mockReturnValueOnce(json({ kind: 'ask', text: 'Q1' }))
    render(<Chat />)
    expect(await screen.findByText(/Something went wrong/)).toBeInTheDocument()
  })

  it('announces new messages to screen readers', async () => {
    fetchMock.mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
    render(<Chat />)
    expect(await screen.findByRole('log')).toHaveTextContent('Q1')
  })
})
