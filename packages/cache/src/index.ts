export interface Cache {
  get<T>(key: string): Promise<T | undefined>
  set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>
  delete(key: string): Promise<void>
  clear(prefix?: string): Promise<void>
}

interface CacheEntry {
  readonly value: unknown
  readonly expiresAt?: number
}

export class MemoryCache implements Cache {
  private readonly entries = new Map<string, CacheEntry>()

  async get<T>(key: string): Promise<T | undefined> {
    const entry = this.entries.get(key)
    if (!entry) return undefined
    if (entry.expiresAt !== undefined && entry.expiresAt <= Date.now()) {
      this.entries.delete(key)
      return undefined
    }
    return entry.value as T
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    this.entries.set(key, {
      value,
      ...(ttlSeconds !== undefined ? { expiresAt: Date.now() + ttlSeconds * 1000 } : {}),
    })
  }

  async delete(key: string): Promise<void> {
    this.entries.delete(key)
  }

  async clear(prefix?: string): Promise<void> {
    if (!prefix) {
      this.entries.clear()
      return
    }
    for (const key of this.entries.keys()) if (key.startsWith(prefix)) this.entries.delete(key)
  }
}
