import { createHash } from 'node:crypto'
import type { Usage } from './llm'
import type { CounterStore } from './store'

export const DEVICE_PER_DAY = 42
export const IP_PER_DAY = 200
export const MONTHLY_CAP_USD = 25

const hash = (kind: string, value: string) =>
  `${kind}:${createHash('sha256').update(value).digest('hex')}`

export async function checkRequest(
  store: CounterStore,
  ids: { device: string; ip: string },
  now: Date,
): Promise<'ok' | 'device_limit' | 'ip_limit' | 'budget'> {
  if ((await store.getSpend(now.toISOString().slice(0, 7))) >= MONTHLY_CAP_USD) return 'budget'
  const day = now.toISOString().slice(0, 10)
  if ((await store.incr(hash('device', ids.device), day)) > DEVICE_PER_DAY) return 'device_limit'
  if ((await store.incr(hash('ip', ids.ip), day)) > IP_PER_DAY) return 'ip_limit'
  return 'ok'
}

const price = (name: string) => {
  const v = Number(process.env[name])
  if (!process.env[name] || !Number.isFinite(v) || v < 0)
    throw new Error(`${name} must be set to a price in USD per million tokens`)
  return v
}

export async function recordUsage(store: CounterStore, usage: Usage, now: Date): Promise<void> {
  const usd =
    (usage.input * price('GROQ_PRICE_IN_PER_M') + usage.output * price('GROQ_PRICE_OUT_PER_M')) / 1e6
  await store.addSpend(now.toISOString().slice(0, 7), usd)
}
