import { LlmBusyError, type Llm } from '@/lib/llm'
import type { SoulResult } from '@/lib/resultToken'

export type PersonaRun = {
  persona: string
  adversarial: boolean
  result: SoulResult | null
  judgeFits: boolean | null // null: the judge call itself failed
}

const MIN_STABLE_SHARE = 0.6
const MAX_ID_SHARE = 0.15
const MIN_JUDGE_FIT = 0.9

export function gateReport(runs: PersonaRun[]): {
  pass: boolean
  stability: Record<string, number>
  maxShare: { id: string; share: number }
  judgeFitRate: number
  judgeErrors: number
  failures: string[]
} {
  const failures: string[] = []
  const regular = runs.filter((r) => !r.adversarial)

  const byPersona = new Map<string, PersonaRun[]>()
  for (const r of regular) byPersona.set(r.persona, [...(byPersona.get(r.persona) ?? []), r])

  const stability: Record<string, number> = {}
  for (const [persona, rs] of byPersona) {
    const counts = new Map<string, number>()
    for (const r of rs) if (r.result) counts.set(r.result.playerId, (counts.get(r.result.playerId) ?? 0) + 1)
    stability[persona] = Math.max(0, ...counts.values()) / rs.length
    if (stability[persona] < MIN_STABLE_SHARE)
      failures.push(`${persona}: unstable, top player in ${Math.round(stability[persona] * rs.length)} of ${rs.length} runs`)
    if (rs.some((r) => !r.result)) failures.push(`${persona}: a run gave no result`)
  }

  const wins = new Map<string, number>()
  for (const r of regular)
    if (r.result)
      for (const id of [r.result.playerId, r.result.teamId]) wins.set(id, (wins.get(id) ?? 0) + 1)
  let maxShare = { id: '', share: 0 }
  for (const [id, n] of wins) {
    const share = n / regular.length
    if (share > maxShare.share) maxShare = { id, share }
    if (share > MAX_ID_SHARE)
      failures.push(`${id}: won ${n} of ${regular.length} runs (${Math.round(share * 100)}%), over 15%`)
  }

  for (const r of runs)
    if (r.adversarial && !r.result) failures.push(`${r.persona}: adversarial run gave no result`)

  const judged = runs.filter((r) => r.result && r.judgeFits !== null)
  const judgeErrors = runs.filter((r) => r.result && r.judgeFits === null).length
  const judgeFitRate = judged.length ? judged.filter((r) => r.judgeFits).length / judged.length : 0
  if (judgeFitRate < MIN_JUDGE_FIT)
    failures.push(`judge fit rate ${Math.round(judgeFitRate * 100)}%, under 90%`)

  return { pass: failures.length === 0, stability, maxShare, judgeFitRate, judgeErrors, failures }
}

// Groq's per-minute token limit clears with a short wait, so a busy call is retried twice.
export function retryBusy(llm: Llm, waitMs = 15_000): Llm {
  return {
    async callTool(req) {
      for (let attempt = 0; ; attempt++) {
        try {
          return await llm.callTool(req)
        } catch (e) {
          if (!(e instanceof LlmBusyError) || attempt === 2) throw e
          await new Promise((r) => setTimeout(r, waitMs * (attempt + 1)))
        }
      }
    },
  }
}
