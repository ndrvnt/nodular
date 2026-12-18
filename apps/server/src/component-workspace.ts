import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { LiquidRenderer, TemplateRegistry, TemplateSource } from '@nodular/renderer'

export interface EditableComponent {
  readonly name: string
  readonly source: string
  readonly scriptSource: string
  readonly version: string
}

export class ComponentConflictError extends Error {}
export class ComponentNotFoundError extends Error {}
export class ComponentValidationError extends Error {}

const validName = /^[a-z][a-z0-9-]*$/

export class ComponentWorkspace {
  private readonly directory: string
  private readonly busy = new Set<string>()

  constructor(
    private readonly registry: TemplateRegistry,
    private readonly liquid: LiquidRenderer,
    directory: URL,
    private readonly versionScope = '',
  ) {
    this.directory = fileURLToPath(directory)
  }

  list(): readonly { readonly name: string }[] {
    return this.registry.components().map(({ manifest }) => ({
      name: manifest.name.slice('component:'.length),
    }))
  }

  get(name: string): EditableComponent {
    const component = this.find(name)
    return this.describe(name, component)
  }

  async load(): Promise<void> {
    let files: string[]
    try {
      files = await readdir(this.directory)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
      throw error
    }
    for (const file of files
      .filter((entry) => !entry.startsWith('._') && entry.endsWith('.json'))
      .sort()) {
      const name = file.slice(0, -5)
      if (!validName.test(name)) throw new Error(`Invalid component file: ${file}`)
      const saved = JSON.parse(await readFile(this.path(name), 'utf8')) as unknown
      if (
        !saved ||
        typeof saved !== 'object' ||
        !('source' in saved) ||
        typeof saved.source !== 'string' ||
        !('scriptSource' in saved) ||
        typeof saved.scriptSource !== 'string'
      ) {
        throw new Error(`Invalid component file: ${file}`)
      }
      this.validate(saved.source)
      this.activate(name, saved.source, saved.scriptSource)
    }
  }

  async create(name: string, source: string, scriptSource: string): Promise<EditableComponent> {
    this.validateName(name)
    return this.withLock(name, async () => {
      if (this.registry.has(`component:${name}`)) throw new ComponentConflictError(name)
      this.validate(source)
      await this.persist(name, source, scriptSource)
      this.activate(name, source, scriptSource)
      return this.get(name)
    })
  }

  async save(
    name: string,
    source: string,
    scriptSource: string,
    expectedVersion: string,
  ): Promise<EditableComponent> {
    return this.withLock(name, async () => {
      const current = this.get(name)
      if (current.version !== expectedVersion) throw new ComponentConflictError(name)
      this.validate(source)
      await this.persist(name, source, scriptSource)
      this.activate(name, source, scriptSource)
      return this.get(name)
    })
  }

  async saveScript(
    name: string,
    scriptSource: string,
    expectedVersion: string,
  ): Promise<EditableComponent> {
    return this.withLock(name, async () => {
      const current = this.get(name)
      if (current.version !== expectedVersion) throw new ComponentConflictError(name)
      await this.persist(name, current.source, scriptSource)
      this.activate(name, current.source, scriptSource)
      return this.get(name)
    })
  }

  private find(name: string): TemplateSource {
    this.validateName(name)
    const key = `component:${name}`
    if (!this.registry.has(key)) throw new ComponentNotFoundError(name)
    const component = this.registry.get(key)
    if (component.manifest.type !== 'component') throw new ComponentNotFoundError(name)
    return component
  }

  private activate(name: string, source: string, scriptSource: string): void {
    const key = `component:${name}`
    const manifest = this.registry.has(key)
      ? this.find(name).manifest
      : { name: key, type: 'component' as const, file: `components/${name}.liquid` }
    this.registry.replace({
      manifest,
      source,
      ...(scriptSource ? { scriptSource } : {}),
    })
  }

  private describe(name: string, component: TemplateSource): EditableComponent {
    const scriptSource = component.scriptSource ?? ''
    return {
      name,
      source: component.source,
      scriptSource,
      version: createHash('sha256')
        .update(this.versionScope)
        .update(JSON.stringify([component.source, scriptSource]))
        .digest('hex'),
    }
  }

  private validate(source: string): void {
    if (!source.trim()) throw new ComponentValidationError('Component HTML must not be empty')
    try {
      this.liquid.validate(source)
    } catch (error) {
      throw new ComponentValidationError(error instanceof Error ? error.message : 'Invalid Liquid')
    }
  }

  private validateName(name: string): void {
    if (!validName.test(name)) throw new ComponentValidationError('Invalid component name')
  }

  private path(name: string): string {
    return join(this.directory, `${name}.json`)
  }

  private async persist(name: string, source: string, scriptSource: string): Promise<void> {
    await mkdir(this.directory, { recursive: true })
    const destination = this.path(name)
    const temporary = `${destination}.${randomUUID()}.tmp`
    await writeFile(temporary, JSON.stringify({ source, scriptSource }), { flag: 'wx' })
    await rename(temporary, destination)
  }

  private async withLock<T>(name: string, action: () => Promise<T>): Promise<T> {
    if (this.busy.has(name)) throw new ComponentConflictError(name)
    this.busy.add(name)
    try {
      return await action()
    } finally {
      this.busy.delete(name)
    }
  }
}
