import { eq } from 'drizzle-orm'

import { type PluginConfigStore, type SecretBox } from '@nodular/core'

import { pluginConfigs } from './schema.js'
import type { NodularDatabase } from './database.js'

export class PostgresPluginConfigStore implements PluginConfigStore {
  public constructor(
    private readonly db: NodularDatabase,
    private readonly secrets: SecretBox,
  ) {}

  async get<T>(pluginName: string): Promise<T | undefined> {
    const [row] = await this.db
      .select()
      .from(pluginConfigs)
      .where(eq(pluginConfigs.pluginName, pluginName))
      .limit(1)
    return row ? this.secrets.decrypt<T>(row.encryptedPayload) : undefined
  }

  async set<T>(pluginName: string, value: T): Promise<void> {
    const encryptedPayload = this.secrets.encrypt(value)
    await this.db
      .insert(pluginConfigs)
      .values({ pluginName, encryptedPayload, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: pluginConfigs.pluginName,
        set: { encryptedPayload, updatedAt: new Date() },
      })
  }
}
