import { asc, eq } from 'drizzle-orm'

import type { PluginInstallation, PluginInstallationStore } from '@nodular/core'

import { pluginInstallations } from './schema.js'
import type { NodularDatabase } from './database.js'

export class PostgresPluginInstallationStore implements PluginInstallationStore {
  public constructor(private readonly db: NodularDatabase) {}

  async get(name: string): Promise<PluginInstallation | undefined> {
    const [row] = await this.db
      .select()
      .from(pluginInstallations)
      .where(eq(pluginInstallations.name, name))
      .limit(1)
    return row ? this.toInstallation(row) : undefined
  }

  async list(): Promise<readonly PluginInstallation[]> {
    const rows = await this.db
      .select()
      .from(pluginInstallations)
      .orderBy(asc(pluginInstallations.name))
    return rows.map((row) => this.toInstallation(row))
  }

  async save(plugin: PluginInstallation): Promise<void> {
    await this.db
      .insert(pluginInstallations)
      .values({
        name: plugin.name,
        version: plugin.version,
        status: plugin.status,
        ...(plugin.integrity ? { integrity: plugin.integrity } : {}),
        installedAt: plugin.installedAt,
        updatedAt: plugin.updatedAt,
      })
      .onConflictDoUpdate({
        target: pluginInstallations.name,
        set: {
          version: plugin.version,
          status: plugin.status,
          ...(plugin.integrity ? { integrity: plugin.integrity } : {}),
          updatedAt: plugin.updatedAt,
        },
      })
  }

  private toInstallation(row: typeof pluginInstallations.$inferSelect): PluginInstallation {
    return {
      name: row.name,
      version: row.version,
      status: row.status as PluginInstallation['status'],
      ...(row.integrity ? { integrity: row.integrity } : {}),
      installedAt: row.installedAt,
      updatedAt: row.updatedAt,
    }
  }
}
