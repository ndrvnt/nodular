import type { Session, SessionStore } from '@nodular/auth'
import { createClient } from 'redis'

type RedisSessionClient = ReturnType<typeof createClient>

export async function connectRedisSessionStore(url: string): Promise<{
  readonly client: RedisSessionClient
  readonly store: RedisSessionStore
  close(): Promise<void>
}> {
  const client = createClient({ url })
  await client.connect()
  const store = new RedisSessionStore(client)
  return {
    client,
    store,
    close: async () => {
      await client.quit()
    },
  }
}

export class RedisSessionStore implements SessionStore {
  public constructor(
    private readonly client: RedisSessionClient,
    private readonly prefix = 'nodular:session:',
  ) {}

  async get(id: string): Promise<Session | undefined> {
    const value = await this.client.get(`${this.prefix}${id}`)
    if (!value) return undefined
    return JSON.parse(value) as Session
  }

  async set(session: Session, ttlSeconds: number): Promise<void> {
    await this.client.set(`${this.prefix}${session.id}`, JSON.stringify(session), {
      EX: ttlSeconds,
    })
  }

  async delete(id: string): Promise<void> {
    await this.client.del(`${this.prefix}${id}`)
  }
}
