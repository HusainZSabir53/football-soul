import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Chat } from './Chat'

const replace = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }))
const track = vi.fn()
vi.mock('@vercel/analytics', () => ({ track: (...a: unknown[]) => track(...a) }))

const ask = (text: string, choices: string[], trait = 'heart_head') => ({ kind: 'ask', text, choices, trait })
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }))

let fetchMock: ReturnType<typeof vi.fn>
const sentBody = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body)

beforeEach(() => {
  replace.mockReset()
  track.mockReset()
  sessionStorage.clear()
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

  it('keeps a re-ask in the history and does not count the off-topic message as an answer', async () => {
    fetchMock
      .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      .mockReturnValueOnce(json({ ...ask('Ha, fine! So, Q1?', ['All in', 'Stay calm']), reask: true }))
      .mockReturnValueOnce(json(ask('Q2', ['A', 'B'])))
    render(<Chat />)
    await screen.findByText('Q1')
    fireEvent.change(screen.getByLabelText(/own words/i), { target: { value: 'hi how are you' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await screen.findByText('Ha, fine! So, Q1?')
    expect(screen.getByText('0 answered')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /All in/ }))
    await screen.findByText('Q2')
    expect(sentBody(2).history[2]).toEqual({ role: 'ai', text: 'Ha, fine! So, Q1?', trait: 'heart_head', reask: true })
    expect(screen.getByText('1 answered')).toBeInTheDocument()
  })

  it('hides typing and the mic in the quick-fire round, so only the choices remain', async () => {
    fetchMock.mockReturnValueOnce(json({ ...ask('Quick Q1', ['Yes', 'No']), scripted: true }))
    render(<Chat />)
    await screen.findByText('Quick Q1')
    expect(screen.queryByLabelText(/own words/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Yes/ })).toBeInTheDocument()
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
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/r/abc.def'), { timeout: 2500 })
    expect(track).toHaveBeenCalledWith('Chat completed', { mode: 'ai' })
  })

  it('tracks a quick-fire chat as its own mode', async () => {
    fetchMock
      .mockReturnValueOnce(json({ ...ask('Quick Q1', ['Yes', 'No']), scripted: true }))
      .mockReturnValueOnce(json({ kind: 'result', token: 'abc.def' }))
    render(<Chat />)
    fireEvent.click(await screen.findByRole('button', { name: /Yes/ }))
    await waitFor(() => expect(track).toHaveBeenCalledWith('Chat completed', { mode: 'quick-fire' }))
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
    expect(replace).not.toHaveBeenCalled()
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
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/r/abc.def'), { timeout: 2500 })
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

  describe('saved chat', () => {
    const KEY = 'football-soul:chat'
    const saved = () => JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    const seed = (answers: number, choices = ['Keep going', 'Stop']) => {
      const history = []
      for (let i = 0; i < answers; i++) history.push({ role: 'ai', text: `Q${i + 1}` }, { role: 'user', text: `A${i + 1}` })
      history.push({ role: 'ai', text: 'Last Q', trait: 'heart_head' })
      sessionStorage.setItem(KEY, JSON.stringify({ history, choices }))
    }

    it('saves the history and choices after each reply', async () => {
      fetchMock.mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      render(<Chat />)
      await screen.findByText('Q1')
      expect(saved()).toEqual({ history: [{ role: 'ai', text: 'Q1', trait: 'heart_head' }], choices: ['All in', 'Stay calm'] })
    })

    it('restores a saved chat without calling the API', async () => {
      seed(2)
      render(<Chat />)
      expect(screen.getByText('Last Q')).toBeInTheDocument()
      expect(screen.getByText('A2')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /Keep going/ })).toBeInTheDocument()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('clears the saved chat on Start over', async () => {
      seed(2)
      fetchMock.mockReturnValueOnce(new Promise(() => {}))
      render(<Chat />)
      fireEvent.click(screen.getByRole('button', { name: /start over/i }))
      expect(saved()).toBeNull()
      expect(sentBody(0)).toEqual({ history: [] })
    })

    it('clears the saved chat on the Back arrow', async () => {
      seed(2)
      const onExit = vi.fn()
      render(<Chat onExit={onExit} />)
      fireEvent.click(screen.getByRole('button', { name: 'Back to start' }))
      expect(onExit).toHaveBeenCalled()
      expect(saved()).toBeNull()
    })

    it('clears the saved chat when the result arrives', async () => {
      seed(8)
      fetchMock.mockReturnValueOnce(json({ kind: 'result', token: 'abc.def' }))
      render(<Chat />)
      fireEvent.click(screen.getByRole('button', { name: /Keep going/ }))
      expect(await screen.findByText('Goal!')).toBeInTheDocument()
      expect(saved()).toBeNull()
    })

    it('adds a history entry, and the browser back returns to the cover', async () => {
      seed(2)
      window.history.replaceState(null, '')
      const onExit = vi.fn()
      render(<Chat onExit={onExit} />)
      expect(window.history.state).toEqual({ chat: 1 })
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }))
      expect(onExit).toHaveBeenCalled()
      expect(saved()).toBeNull()
    })

    describe('slow final reply', () => {
      beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }))
      afterEach(() => vi.useRealTimers())

      it('shows the match report after 2.5s once 8 answers are in, with a rotating ticker', async () => {
        seed(7)
        let resolve!: (r: Response) => void
        fetchMock.mockReturnValueOnce(new Promise<Response>((r) => (resolve = r)))
        render(<Chat />)
        fireEvent.click(screen.getByRole('button', { name: /Keep going/ }))
        expect(screen.getByRole('status')).toHaveTextContent('Gaffer is thinking…')
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2500)
        })
        expect(screen.getByRole('status')).toHaveTextContent(/Full-time match report/i)
        expect(screen.getByRole('status')).toHaveTextContent('Checking the replays…')
        await act(async () => {
          await vi.advanceTimersByTimeAsync(2500)
        })
        expect(screen.getByRole('status')).toHaveTextContent('Weighing up your answers…')

        await act(async () => resolve(new Response(JSON.stringify(ask('Q9', ['A', 'B'])))))
        expect(screen.getByText('Q9')).toBeInTheDocument()
        expect(screen.queryByText(/Full-time match report/i)).toBeNull()
      })

      it('keeps the small thinking bubble before 8 answers', async () => {
        seed(6)
        fetchMock.mockReturnValueOnce(new Promise(() => {}))
        render(<Chat />)
        fireEvent.click(screen.getByRole('button', { name: /Keep going/ }))
        await act(async () => {
          await vi.advanceTimersByTimeAsync(5000)
        })
        expect(screen.getByRole('status')).toHaveTextContent('Gaffer is thinking…')
      })

      it('shows GOAL! for 1.2s before going to the result', async () => {
        seed(8)
        fetchMock.mockReturnValueOnce(json({ kind: 'result', token: 'abc.def' }))
        render(<Chat />)
        fireEvent.click(screen.getByRole('button', { name: /Keep going/ }))
        expect((await screen.findByText('Goal!')).closest('[role="status"]')).not.toBeNull()
        expect(replace).not.toHaveBeenCalled()
        await act(async () => {
          await vi.advanceTimersByTimeAsync(1200)
        })
        expect(replace).toHaveBeenCalledWith('/r/abc.def')
      })
    })
  })

  describe('focus', () => {
    it('moves focus to the first choice after a new question', async () => {
      fetchMock.mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
      render(<Chat />)
      await screen.findByText('Q1')
      expect(screen.getByRole('button', { name: /All in/ })).toHaveFocus()
    })

    it('focuses the text input when a question has no choices', async () => {
      fetchMock.mockReturnValueOnce(json(ask('Q1', [])))
      render(<Chat />)
      await screen.findByText('Q1')
      expect(screen.getByLabelText(/own words/i)).toHaveFocus()
    })

    it('keeps focus in the text input for someone typing their answers', async () => {
      fetchMock
        .mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
        .mockReturnValueOnce(json(ask('Q2', ['C', 'D'])))
      render(<Chat />)
      await screen.findByText('Q1')
      const input = screen.getByLabelText(/own words/i)
      input.focus()
      fireEvent.change(input, { target: { value: 'typed' } })
      fireEvent.submit(input)
      await screen.findByText('Q2')
      expect(input).toHaveFocus()
    })

    it('scrolls the newest Gaffer bubble into view', async () => {
      const scroll = vi.fn()
      Element.prototype.scrollIntoView = scroll
      fetchMock.mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
      render(<Chat />)
      await screen.findByText('Q1')
      expect(scroll.mock.contexts).toContain(screen.getByText('Q1'))
      delete (Element.prototype as Partial<Element>).scrollIntoView
    })

    it('makes the input read-only, not disabled, while waiting, and blocks a send', async () => {
      fetchMock
        .mockReturnValueOnce(json(ask('Q1', ['All in', 'Stay calm'])))
        .mockReturnValueOnce(new Promise(() => {}))
      render(<Chat />)
      const input = screen.getByLabelText(/own words/i)
      fireEvent.click(await screen.findByRole('button', { name: /All in/ }))
      expect(input).toBeEnabled()
      expect(input).toHaveAttribute('readonly')
      fireEvent.change(input, { target: { value: 'again' } })
      fireEvent.submit(input)
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })
  })

  it('shows a character counter past 400 characters', async () => {
    fetchMock.mockReturnValueOnce(json(ask('Q1', ['A', 'B'])))
    render(<Chat />)
    await screen.findByText('Q1')
    const input = screen.getByLabelText(/own words/i)
    fireEvent.change(input, { target: { value: 'x'.repeat(400) } })
    expect(screen.queryByText('400/500')).toBeNull()
    fireEvent.change(input, { target: { value: 'x'.repeat(480) } })
    expect(screen.getByText('480/500')).toBeInTheDocument()
  })
})
