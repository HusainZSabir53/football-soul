import { LlmFormatError, type ChatMsg, type Llm, type Usage } from './llm'
import { GIVE_RESULT_TOOL, pickSystemPrompt } from './prompts'
import type { Shortlist } from './shortlist'
import type { SoulResult } from './resultToken'

const SOUL_MAX = 40
const WHY_MAX = 280

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text
  const head = text.slice(0, max)
  const wordBroken = !/\s/.test(text[max])
  const space = head.lastIndexOf(' ')
  return (wordBroken && space > 0 ? head.slice(0, space) : head).trimEnd()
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
): Promise<{ result: SoulResult; usage: Usage }> {
  const usage: Usage = { input: 0, output: 0 }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await llm.callTool({
        system: pickSystemPrompt(read, list),
        messages: history,
        tools: [GIVE_RESULT_TOOL],
        force: 'give_result',
      })
      usage.input += res.usage.input
      usage.output += res.usage.output
      const result = parseResult(res.args, list)
      if (result) return { result, usage }
    } catch (e) {
      if (!(e instanceof LlmFormatError)) throw e
    }
  }
  if (!list.player.length || !list.legend.length || !list.team.length || !list.style.length)
    throw new LlmFormatError('No profiles to fall back on')
  return {
    result: {
      soul: 'Your Football Soul',
      playerId: list.player[0].id,
      legendId: list.legend[0].id,
      teamId: list.team[0].id,
      styleId: list.style[0].id,
      why: cutAtWord(read.trim(), WHY_MAX),
    },
    usage,
  }
}
