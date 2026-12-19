import { createHmac } from 'node:crypto'
import type { Usage } from './llm'
import type { CounterStore } from './store'

export const DEVICE_PER_DAY = 42
export const IP_PER_DAY = 600
export const MONTHLY_CAP_USD = 25

const hash = (kind: string, value: string, secret: string) =>
  `${kind}:${createHmac('sha256', secret).update(value).digest('hex')}`

// An IPv6 user holds a whole /64, so key on that or one person gets unlimited addresses.
export function ipBucket(ip: string): string {
  const v6 = ip.split('%')[0]
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(v6)
  if (mapped) return mapped[1]
  if (!v6.includes(':')) return ip
  const [head, tail] = v6.split('::')
  const h = head ? head.split(':') : []
  const t = tail ? tail.split(':') : []
  if (tail === undefined ? h.length !== 8 : h.length + t.length > 7) return ip
  const groups = [...h, ...Array(8 - h.length - t.length).fill('0'), ...t]
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':') + '::/64'
}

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
  if ((await store.incr(hash('ip', ipBucket(ids.ip), secret), day)) > IP_PER_DAY) return 'ip_limit'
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
