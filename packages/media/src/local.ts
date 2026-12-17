import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

import type { MediaStorage } from './index.js'

export class LocalMediaStorage implements MediaStorage {
  public constructor(
    private readonly rootDirectory: string,
    private readonly publicBaseUrl = '/media',
  ) {}

  async put(key: string, content: Uint8Array): Promise<void> {
    const path = join(this.rootDirectory, key)
    await mkdir(join(path, '..'), { recursive: true })
    await writeFile(path, content)
  }

  async get(key: string): Promise<Uint8Array | undefined> {
    try {
      return await readFile(join(this.rootDirectory, key))
    } catch {
      return undefined
    }
  }

  async delete(key: string): Promise<void> {
    await rm(join(this.rootDirectory, key), { force: true })
  }

  async publicUrl(key: string): Promise<string> {
    return `${this.publicBaseUrl}/${encodeURI(key)}`
  }

  async signedUrl(key: string, expiresInSeconds: number): Promise<string> {
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds
    const signature = createHash('sha256').update(`${key}:${expires}`).digest('hex')
    return `${this.publicBaseUrl}/${encodeURI(key)}?expires=${expires}&signature=${signature}`
  }
}
