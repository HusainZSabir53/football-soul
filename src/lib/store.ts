import { neon, type NeonQueryFunction } from '@neondatabase/serverless'

export interface CounterStore {
  incr(key: string, day: string): Promise<number>
  addSpend(month: string, usd: number): Promise<number>
  getSpend(month: string): Promise<number>
}

export class MemoryStore implements CounterStore {
  private counters = new Map<string, number>()
  private spend = new Map<string, number>()

  async incr(key: string, day: string) {
    const k = `${key}|${day}`
    const n = (this.counters.get(k) ?? 0) + 1
    this.counters.set(k, n)
    return n
  }

  async addSpend(month: string, usd: number) {
    const total = (this.spend.get(month) ?? 0) + usd
    this.spend.set(month, total)
    return total
  }

  async getSpend(month: string) {
    return this.spend.get(month) ?? 0
  }

  keys() {
    return [...this.counters.keys()].map((k) => k.split('|')[0])
  }
}

export class PgStore implements CounterStore {
  private sql: NeonQueryFunction<false, false>

  constructor(databaseUrl: string) {
    this.sql = neon(databaseUrl)
  }

  async incr(key: string, day: string) {
    const rows = await this.sql`
      insert into counters (key, day, n) values (${key}, ${day}::date, 1)
      on conflict (key, day) do update set n = counters.n + 1
      returning n`
    return Number(rows[0].n)
  }

  async addSpend(month: string, usd: number) {
    const rows = await this.sql`
      insert into spend (month, usd) values (${month}, ${usd})
      on conflict (month) do update set usd = spend.usd + excluded.usd
      returning usd`
    return Number(rows[0].usd)
  }

  async getSpend(month: string) {
    const rows = await this.sql`select usd from spend where month = ${month}`
    return rows.length ? Number(rows[0].usd) : 0
  }
}
