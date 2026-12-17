import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export interface StaticFile {
  readonly path: string
  readonly content: string | Uint8Array
}

export interface StaticOutput {
  publish(releaseId: string, files: readonly StaticFile[]): Promise<void>
  activeRelease(): Promise<string | undefined>
}

export class LocalStaticOutput implements StaticOutput {
  private readonly releasesDirectory: string
  private readonly activeFile: string

  public constructor(private readonly rootDirectory: string) {
    this.releasesDirectory = join(rootDirectory, 'releases')
    this.activeFile = join(rootDirectory, 'active-release')
  }

  async publish(releaseId: string, files: readonly StaticFile[]): Promise<void> {
    await mkdir(this.releasesDirectory, { recursive: true })
    const temporaryDirectory = join(this.releasesDirectory, `.tmp-${releaseId}`)
    const releaseDirectory = join(this.releasesDirectory, releaseId)
    await rm(temporaryDirectory, { recursive: true, force: true })
    await mkdir(temporaryDirectory, { recursive: true })

    for (const file of files) {
      const destination = join(temporaryDirectory, file.path)
      await mkdir(join(destination, '..'), { recursive: true })
      await writeFile(destination, file.content)
    }

    await rm(releaseDirectory, { recursive: true, force: true })
    await rename(temporaryDirectory, releaseDirectory)
    await writeFile(this.activeFile, releaseId, 'utf8')
  }

  async activeRelease(): Promise<string | undefined> {
    try {
      return (await readFile(this.activeFile, 'utf8')).trim() || undefined
    } catch {
      return undefined
    }
  }
}
