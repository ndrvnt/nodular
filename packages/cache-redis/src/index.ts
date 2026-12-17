import type { Cache } from '@nodular/cache'
import type { RedisClientType } from 'redis'

export class RedisCache implements Cache {
  public constructor(
    private readonly client: RedisClientType,
    private readonly prefix = 'nodular:cache:',
  ) {}

  async get<T>(key: string): Promise<T | undefined> {
    const value = await this.client.get(`${this.prefix}${key}`)
    return value ? (JSON.parse(value) as T) : undefined
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const encoded = JSON.stringify(value)
    if (ttlSeconds === undefined) {
      await this.client.set(`${this.prefix}${key}`, encoded)
    } else {
      await this.client.set(`${this.prefix}${key}`, encoded, { EX: ttlSeconds })
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.del(`${this.prefix}${key}`)
  }

  async clear(prefix = ''): Promise<void> {
    for await (const key of this.client.scanIterator({ MATCH: `${this.prefix}${prefix}*` })) {
      await this.client.del(key)
    }
  }
}
