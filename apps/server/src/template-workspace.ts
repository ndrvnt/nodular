import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

import type { LiquidRenderer, TemplateRegistry } from '@nodular/renderer'

export interface EditableTemplate {
  readonly name: string
  readonly source: string
  readonly version: string
  readonly file: string
}

export class TemplateVersionConflictError extends Error {}

export class TemplateWorkspace {
  private readonly directory: string

  constructor(
    private readonly registry: TemplateRegistry,
    private readonly liquid: LiquidRenderer,
    directory: URL,
    private readonly versionScope = '',
  ) {
    this.directory = fileURLToPath(directory)
  }

  list(): readonly EditableTemplate[] {
    return this.registry
      .list()
      .filter((template) => template.manifest.type === 'page')
      .map((template) => ({
        name: template.manifest.name,
        source: template.source,
        version: this.version(template.source),
        file: template.manifest.file,
      }))
  }

  async load(): Promise<void> {
    for (const template of this.registry.list()) {
      if (template.manifest.type !== 'page') continue
      try {
        const source = await readFile(this.path(template.manifest.name), 'utf8')
        this.liquid.validate(source)
        this.registry.replace({ manifest: template.manifest, source })
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    }
  }

  async save(name: string, source: string, expectedVersion: string): Promise<EditableTemplate> {
    const template = this.registry.get(name)
    if (template.manifest.type !== 'page') throw new Error('Only page templates are editable')
    if (this.version(template.source) !== expectedVersion) throw new TemplateVersionConflictError()
    if (!source.trim()) throw new Error('Template must not be empty')
    this.liquid.validate(source)
    await mkdir(this.directory, { recursive: true })
    const destination = this.path(name)
    const temporary = `${destination}.${randomUUID()}.tmp`
    await writeFile(temporary, source, { flag: 'wx' })
    await rename(temporary, destination)
    this.registry.replace({ manifest: template.manifest, source })
    return { name, source, version: this.version(source), file: template.manifest.file }
  }

  private path(name: string): string {
    // The name is first resolved through the registry; no user path is accepted.
    return join(this.directory, `${name.replace(/[^a-zA-Z0-9_-]/g, '_')}.liquid`)
  }

  private version(source: string): string {
    return createHash('sha256').update(this.versionScope).update(source).digest('hex')
  }
}
