import { MIN_RETRY_MS } from './interview'
import { LlmBusyError, LlmDailyQuotaError, LlmFormatError, type ChatMsg, type Llm, type Usage } from './llm'
import { GIVE_RESULT_TOOL, pickSystemPrompt } from './prompts'
import type { Shortlist } from './shortlist'
import type { SoulResult } from './resultToken'

const SOUL_MAX = 40
export const WHY_MAX = 280

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

const SENTENCE_MIN = 80

// Counts code points, not UTF-16 units, so emoji are never split.
export function cutAtWord(text: string, max: number): string {
  const chars = Array.from(text)
  if (chars.length <= max) return text
  const probe = chars.slice(0, max + 1).join('')
  let sentenceEnd = 0
  for (const m of probe.matchAll(/[.!?]["'”’]?(?=\s|$)/g)) {
    const end = Array.from(probe.slice(0, m.index + m[0].length)).length
    if (end <= max) sentenceEnd = end
  }
  if (sentenceEnd >= SENTENCE_MIN) return chars.slice(0, sentenceEnd).join('')
  const head = chars.slice(0, max - 1)
  const space = head.lastIndexOf(' ')
  const wordBroken = !/\s/.test(chars[max - 1])
  return (wordBroken && space > 0 ? head.slice(0, space) : head).join('').trimEnd() + '…'
}

function parseResult(args: unknown, list: Shortlist): SoulResult | null {
  if (typeof args !== 'object' || args === null) return null
  const a = args as Record<string, unknown>
  const inList = (id: unknown, kind: keyof Shortlist): id is string =>
    typeof id === 'string' && list[kind].some((p) => p.id === id)
  if (!isText(a.soul) || !isText(a.why)) return null
  if (!inList(a.playerId, 'player') || !inList(a.legendId, 'legend')) return null
  if (!inList(a.teamId, 'team') || !inList(a.styleId, 'style')) return null
  return {
    soul: a.soul.trim().slice(0, SOUL_MAX).trimEnd(),
    playerId: a.playerId,
    legendId: a.legendId,
    teamId: a.teamId,
    styleId: a.styleId,
    why: cutAtWord(a.why.trim(), WHY_MAX),
  }
}

export async function pickResult(
  history: ChatMsg[],
  read: string,
  list: Shortlist,
  llm: Llm,
  deadline?: number,
): Promise<{ result: SoulResult; usage: Usage }> {
  const usage: Usage = { input: 0, output: 0 }
  const left = () => (deadline === undefined ? Infinity : deadline - Date.now())
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0 && left() < MIN_RETRY_MS) break
    try {
      const res = await llm.callTool({
        system: pickSystemPrompt(read, list),
        messages: history,
        tools: [GIVE_RESULT_TOOL],
        force: 'give_result',
        deadline,
      })
      usage.input += res.usage.input
      usage.output += res.usage.output
      const result = parseResult(res.args, list)
      if (result) return { result, usage }
    } catch (e) {
      // Scoring is done, so a pick that runs out of time gets the fallback, not an error.
      if (e instanceof LlmBusyError && left() < MIN_RETRY_MS) break
      if (e instanceof LlmDailyQuotaError) break
      if (!(e instanceof LlmFormatError)) throw e
    }
  }
  if (!list.player.length || !list.legend.length || !list.team.length || !list.style.length)
    throw new LlmFormatError('No profiles to fall back on')
  return {
    result: {
      soul: 'The Wildcard',
      playerId: list.player[0].id,
      legendId: list.legend[0].id,
      teamId: list.team[0].id,
      styleId: list.style[0].id,
      why: cutAtWord(read.trim(), WHY_MAX),
    },
    usage,
  }
}
