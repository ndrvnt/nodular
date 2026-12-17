import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { SecretBox } from '@nodular/core'

export interface BackupPayload {
  readonly formatVersion: 1
  readonly createdAt: string
  readonly database: unknown
  readonly content: unknown
  readonly configuration: unknown
  readonly plugins: readonly unknown[]
  readonly mediaManifest: readonly unknown[]
}

export class LocalBackupStore {
  public constructor(private readonly directory: string) {}

  async write(id: string, payload: string): Promise<string> {
    await mkdir(this.directory, { recursive: true })
    const path = join(this.directory, `${id}.backup`)
    await writeFile(path, payload, 'utf8')
    return path
  }

  read(id: string): Promise<string> {
    return readFile(join(this.directory, `${id}.backup`), 'utf8')
  }
}

export class BackupManager {
  public constructor(
    private readonly store: LocalBackupStore,
    private readonly secrets: SecretBox,
  ) {}

  async create(payload: BackupPayload): Promise<{ id: string; path: string }> {
    const id = `${payload.createdAt.replace(/[^0-9]/g, '')}-${Math.random().toString(36).slice(2)}`
    const path = await this.store.write(id, this.secrets.encrypt(payload))
    return { id, path }
  }

  async restore<T extends BackupPayload>(id: string): Promise<T> {
    return this.secrets.decrypt<T>(await this.store.read(id))
  }
}
