import { createHmac } from 'node:crypto'
import type { Usage } from './llm'
import type { CounterStore } from './store'

export const DEVICE_PER_DAY = 42
export const IP_PER_DAY = 200
export const MONTHLY_CAP_USD = 25

const hash = (kind: string, value: string, secret: string) =>
  `${kind}:${createHmac('sha256', secret).update(value).digest('hex')}`

export async function checkRequest(
  store: CounterStore,
  ids: { device: string; ip: string },
  now: Date,
  secret: string,
): Promise<'ok' | 'device_limit' | 'ip_limit' | 'budget'> {
  if (!secret) throw new Error('checkRequest needs a non-empty secret to key the id hashes')
  if ((await store.getSpend(now.toISOString().slice(0, 7))) >= MONTHLY_CAP_USD) return 'budget'
  const day = now.toISOString().slice(0, 10)
  if ((await store.incr(hash('device', ids.device, secret), day)) > DEVICE_PER_DAY) return 'device_limit'
  if ((await store.incr(hash('ip', ids.ip, secret), day)) > IP_PER_DAY) return 'ip_limit'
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
