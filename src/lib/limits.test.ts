import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkRequest, ipBucket, recordUsage } from './limits'
import { MemoryStore } from './store'

const day1 = new Date('2026-12-18T10:00:00Z')
const day2 = new Date('2026-12-19T10:00:00Z')
const ids = { device: 'dev-1', ip: '1.2.3.4' }
const SECRET = 'secret-a'

beforeEach(() => {
  process.env.GROQ_PRICE_IN_PER_M = '0.15'
  process.env.GROQ_PRICE_OUT_PER_M = '0.60'
})
afterEach(() => {
  delete process.env.GROQ_PRICE_IN_PER_M
  delete process.env.GROQ_PRICE_OUT_PER_M
})

describe('checkRequest', () => {
  it('allows 42 requests a day per device, then blocks', async () => {
    const store = new MemoryStore()
    for (let i = 1; i <= 42; i++) expect(await checkRequest(store, ids, day1, SECRET)).toBe('ok')
    expect(await checkRequest(store, ids, day1, SECRET)).toBe('device_limit')
  })

  it('resets the next day', async () => {
    const store = new MemoryStore()
    for (let i = 0; i < 43; i++) await checkRequest(store, ids, day1, SECRET)
    expect(await checkRequest(store, ids, day2, SECRET)).toBe('ok')
  })

  it('counts days in UTC', async () => {
    const store = new MemoryStore()
    for (let i = 0; i < 42; i++) await checkRequest(store, ids, new Date('2026-12-18T23:59:00Z'), SECRET)
    expect(await checkRequest(store, ids, new Date('2026-12-18T23:59:59Z'), SECRET)).toBe('device_limit')
    expect(await checkRequest(store, ids, new Date('2026-12-19T00:00:00Z'), SECRET)).toBe('ok')
  })

  it('blocks the 601st request from one IP across different devices', async () => {
    const store = new MemoryStore()
    for (let i = 1; i <= 600; i++)
      expect(await checkRequest(store, { device: `d${i}`, ip: '9.9.9.9' }, day1, SECRET)).toBe('ok')
    expect(await checkRequest(store, { device: 'd601', ip: '9.9.9.9' }, day1, SECRET)).toBe('ip_limit')
  })

  it('keeps other IPs and devices unaffected', async () => {
    const store = new MemoryStore()
    for (let i = 0; i < 43; i++) await checkRequest(store, ids, day1, SECRET)
    expect(await checkRequest(store, { device: 'other', ip: '5.5.5.5' }, day1, SECRET)).toBe('ok')
  })

  it('stores only hashes, never raw ids', async () => {
    const store = new MemoryStore()
    await checkRequest(store, ids, day1, SECRET)
    for (const key of store.keys()) {
      expect(key).not.toContain('dev-1')
      expect(key).not.toContain('1.2.3.4')
    }
  })

  it('keys the ip and device hashes with the secret', async () => {
    const a = new MemoryStore()
    const b = new MemoryStore()
    await checkRequest(a, ids, day1, 'secret-a')
    await checkRequest(b, ids, day1, 'secret-b')
    expect(a.keys()).toHaveLength(2)
    expect(a.keys().sort()).not.toEqual(b.keys().sort())
    const plain = createHash('sha256').update('1.2.3.4').digest('hex')
    expect(a.keys().some((k) => k.includes(plain))).toBe(false)
  })

  it('refuses an empty secret', async () => {
    await expect(checkRequest(new MemoryStore(), ids, day1, '')).rejects.toThrow(/secret/)
  })

  it('returns budget once the month spend reaches 25.00, and a new month is ok', async () => {
    const store = new MemoryStore()
    await store.addSpend('2026-12', 24.99)
    expect(await checkRequest(store, ids, day1, SECRET)).toBe('ok')
    await store.addSpend('2026-12', 0.01)
    expect(await checkRequest(store, ids, day1, SECRET)).toBe('budget')
    expect(await checkRequest(store, ids, new Date('2027-01-01T00:00:00Z'), SECRET)).toBe('ok')
  })

  it('does not count a request that is refused for budget', async () => {
    const store = new MemoryStore()
    await store.addSpend('2026-12', 25)
    await checkRequest(store, ids, day1, SECRET)
    expect(store.keys()).toHaveLength(0)
  })
})

describe('recordUsage', () => {
  it('adds input tokens at the input price', async () => {
    const store = new MemoryStore()
    await recordUsage(store, { input: 1_000_000, output: 0 }, day1)
    expect(await store.getSpend('2026-12')).toBeCloseTo(0.15, 10)
  })

  it('adds output tokens at the output price', async () => {
    const store = new MemoryStore()
    await recordUsage(store, { input: 0, output: 500_000 }, day1)
    expect(await store.getSpend('2026-12')).toBeCloseTo(0.3, 10)
  })

  it('accumulates and files spend under the UTC month', async () => {
    const store = new MemoryStore()
    await recordUsage(store, { input: 1_000_000, output: 0 }, new Date('2026-12-31T23:59:59Z'))
    await recordUsage(store, { input: 1_000_000, output: 0 }, new Date('2027-01-01T00:00:00Z'))
    expect(await store.getSpend('2026-12')).toBeCloseTo(0.15, 10)
    expect(await store.getSpend('2027-01')).toBeCloseTo(0.15, 10)
  })

  it('refuses to record when the price env vars are missing or invalid', async () => {
    const store = new MemoryStore()
    delete process.env.GROQ_PRICE_IN_PER_M
    await expect(recordUsage(store, { input: 1, output: 1 }, day1)).rejects.toThrow(/GROQ_PRICE/)
    process.env.GROQ_PRICE_IN_PER_M = 'abc'
    await expect(recordUsage(store, { input: 1, output: 1 }, day1)).rejects.toThrow(/GROQ_PRICE/)
  })
})

describe('ipBucket', () => {
  it('keys an IPv6 address on its /64 and leaves IPv4 alone', () => {
    expect(ipBucket('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe(ipBucket('2001:0db8:0001:0002::1'))
    expect(ipBucket('2001:db8:1:2::1')).not.toBe(ipBucket('2001:db8:1:3::1'))
    expect(ipBucket('::1')).toBe('0:0:0:0::/64')
    expect(ipBucket('::ffff:1.2.3.4')).toBe('1.2.3.4')
    expect(ipBucket('1.2.3.4')).toBe('1.2.3.4')
    expect(ipBucket('unknown')).toBe('unknown')
  })

  it('counts two addresses in one /64 against the same ip limit', async () => {
    const store = new MemoryStore()
    for (let i = 0; i < 600; i++)
      await checkRequest(store, { device: `d${i}`, ip: `2001:db8:1:2::${i.toString(16)}` }, day1, SECRET)
    expect(await checkRequest(store, { device: 'x', ip: '2001:db8:1:2:ffff::9' }, day1, SECRET)).toBe('ip_limit')
  })
})
