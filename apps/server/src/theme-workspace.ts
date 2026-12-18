import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { Type } from '@sinclair/typebox'
import { Value } from '@sinclair/typebox/value'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { LiquidRenderer, PageRenderer, loadTheme, type ThemeManifest } from '@nodular/renderer'

import { ComponentConflictError, ComponentWorkspace } from './component-workspace.js'
import { TemplateWorkspace } from './template-workspace.js'

const manifestSchema = Type.Object({
  name: Type.String({ pattern: '^[a-z][a-z0-9-]{0,63}$' }),
  version: Type.String({ minLength: 1, maxLength: 100 }),
  templates: Type.Array(
    Type.Object({
      name: Type.String({ pattern: '^(layout|page|partial|component):[a-z][a-z0-9-]*$' }),
      type: Type.Union(
        ['layout', 'page', 'partial', 'component'].map((value) => Type.Literal(value)),
      ),
      file: Type.String({ minLength: 1 }),
      script: Type.Optional(Type.String({ minLength: 1 })),
      defaultProps: Type.Optional(Type.Record(Type.String(), Type.Unknown())),
      regions: Type.Optional(Type.Array(Type.String())),
      supports: Type.Optional(Type.Array(Type.String())),
    }),
    { minItems: 2, maxItems: 200 },
  ),
  assets: Type.Optional(Type.Array(Type.String(), { maxItems: 200 })),
  tokens: Type.Optional(Type.Record(Type.String(), Type.String())),
})

export class ThemeValidationError extends Error {}
export class ThemeConflictError extends Error {}

export interface ThemeSummary {
  readonly id: string
  readonly name: string
  readonly version: string
  readonly active: boolean
  readonly error?: string
}

export interface ThemeRuntime {
  readonly id: string
  readonly root: string
  readonly registry: Awaited<ReturnType<typeof loadTheme>>
  readonly liquid: LiquidRenderer
  readonly renderer: PageRenderer
  readonly templates: TemplateWorkspace
  readonly components: ComponentWorkspace
  readonly head: string
}

export interface ThemeFileDescriptor {
  readonly id: string
  readonly path: string
  readonly language: 'css' | 'javascript'
  readonly component?: string
}

export interface EditableThemeFile extends ThemeFileDescriptor {
  readonly themeId: string
  readonly version: string
  readonly source: string
}

function safePath(value: string): string {
  if (
    !value ||
    value.includes('\\') ||
    value.startsWith('/') ||
    value.includes('\0') ||
    value
      .split('/')
      .some((part) => !part || ['.', '..', '__proto__', 'constructor', 'prototype'].includes(part))
  ) {
    throw new ThemeValidationError(`Percorso tema non valido: ${value}`)
  }
  return value
}

function manifestFrom(value: unknown): ThemeManifest {
  if (!Value.Check(manifestSchema, value))
    throw new ThemeValidationError('Manifest nodular.theme.json non valido')
  const manifest = value as ThemeManifest
  const names = new Set<string>()
  for (const template of manifest.templates) {
    if (!template.name.startsWith(`${template.type}:`) || names.has(template.name))
      throw new ThemeValidationError('Nomi dei template duplicati o incoerenti')
    names.add(template.name)
    safePath(template.file)
    if (template.script) safePath(template.script)
  }
  for (const asset of manifest.assets ?? []) safePath(asset)
  if (!names.has('layout:default') || !names.has('page:default'))
    throw new ThemeValidationError('Servono layout:default e page:default')
  return manifest
}

export class ThemeWorkspace {
  private readonly builtIn: string
  private readonly data: string
  private current?: ThemeRuntime
  private busy = false
  private stateVersion = 'starter'

  constructor(builtIn: URL, data: URL) {
    this.builtIn = fileURLToPath(builtIn)
    this.data = fileURLToPath(data)
  }

  get active(): ThemeRuntime {
    if (!this.current) throw new Error('Temi non inizializzati')
    return this.current
  }

  async initialize(): Promise<void> {
    let id = 'starter'
    try {
      const saved = JSON.parse(await readFile(join(this.data, 'theme.json'), 'utf8')) as {
        id: string
        version?: string
      }
      id = saved.id
      this.stateVersion = saved.version ?? saved.id
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    this.current = await this.build(id)
  }

  async snapshot() {
    const folders = await this.folders()
    const activeThemeId = this.active.id
    const version = this.stateVersion
    const themes: ThemeSummary[] = []
    for (const [id, root] of folders) {
      try {
        const manifest = manifestFrom(
          JSON.parse(await readFile(join(root, 'nodular.theme.json'), 'utf8')),
        )
        themes.push({
          id,
          name: manifest.name,
          version: manifest.version,
          active: id === activeThemeId,
        })
      } catch {
        themes.push({
          id,
          name: id,
          version: '',
          active: id === activeThemeId,
          error: 'Manifest non valido',
        })
      }
    }
    return { activeThemeId, version, themes }
  }

  async activate(
    id: string,
    expectedVersion: string,
    validate?: (theme: ThemeRuntime) => Promise<void>,
  ) {
    if (this.busy) throw new ThemeConflictError('Operazione sui temi già in corso')
    this.busy = true
    try {
      if ((await this.snapshot()).version !== expectedVersion)
        throw new ThemeConflictError('Il tema attivo è cambiato. Ricarica la pagina.')
      const next = await this.build(id)
      await validate?.(next)
      await mkdir(this.data, { recursive: true })
      const temporary = join(this.data, `theme-${randomUUID()}.tmp`)
      const version = randomUUID()
      await writeFile(temporary, JSON.stringify({ id, version }), { flag: 'wx' })
      await rename(temporary, join(this.data, 'theme.json'))
      this.current = next
      this.stateVersion = version
      return await this.snapshot()
    } finally {
      this.busy = false
    }
  }

  async install(archive: Buffer) {
    if (this.busy) throw new ThemeConflictError('Operazione sui temi già in corso')
    this.busy = true
    let staging: string | undefined
    try {
      let total = 0
      let count = 0
      const names = new Set<string>()
      const files = unzipSync(archive, {
        filter: (file) => {
          const name = file.name.replace(/\/$/, '')
          if (name.split('/').some((part) => part === '__MACOSX' || part.startsWith('._')))
            return false
          safePath(name)
          if (names.has(name)) throw new ThemeValidationError('File duplicati nello ZIP')
          names.add(name)
          total += file.originalSize
          count += 1
          if (count > 1000 || total > 30 * 1024 * 1024)
            throw new ThemeValidationError(
              'ZIP troppo grande dopo la decompressione (massimo 30 MB e 1000 file)',
            )
          return !file.name.endsWith('/')
        },
      })
      const manifests = Object.keys(files).filter(
        (name) => name === 'nodular.theme.json' || name.endsWith('/nodular.theme.json'),
      )
      if (manifests.length !== 1)
        throw new ThemeValidationError('Lo ZIP deve contenere un solo nodular.theme.json')
      const manifestFile = manifests[0]!
      const manifest = manifestFrom(JSON.parse(Buffer.from(files[manifestFile]!).toString('utf8')))
      const id = manifest.name
      if ((await this.folders()).has(id))
        throw new ThemeConflictError(
          'Esiste già un tema con questo nome. Cambia name nel manifest.',
        )
      const prefix = manifestFile.slice(0, -'nodular.theme.json'.length)
      const themesDirectory = join(this.data, 'themes')
      await mkdir(themesDirectory, { recursive: true })
      staging = join(themesDirectory, `.upload-${randomUUID()}`)
      await mkdir(staging)
      for (const [name, bytes] of Object.entries(files)) {
        if (!name.startsWith(prefix)) continue
        const relative = safePath(name.slice(prefix.length))
        const destination = join(staging, relative)
        await mkdir(dirname(destination), { recursive: true })
        await writeFile(destination, bytes, { flag: 'wx' })
      }
      await this.prepare(id, staging)
      await rename(staging, join(themesDirectory, id))
      staging = undefined
      return await this.snapshot()
    } catch (error) {
      if (error instanceof ThemeConflictError || error instanceof ThemeValidationError) throw error
      throw new ThemeValidationError(
        error instanceof Error ? error.message : 'Archivio ZIP non valido',
      )
    } finally {
      if (staging) await rm(staging, { recursive: true, force: true })
      this.busy = false
    }
  }

  async baseArchive(): Promise<Buffer> {
    const root = join(this.builtIn, 'starter')
    const manifest = manifestFrom(
      JSON.parse(await readFile(join(root, 'nodular.theme.json'), 'utf8')),
    )
    const paths = new Set<string>(manifest.assets ?? [])
    for (const template of manifest.templates) {
      paths.add(template.file)
      if (template.script) paths.add(template.script)
    }
    const files: Record<string, Uint8Array> = {}
    for (const path of paths) files[safePath(path)] = await readFile(join(root, path))
    files['nodular.theme.json'] = strToU8(
      JSON.stringify({ ...manifest, name: 'my-theme' }, null, 2),
    )
    files['README.md'] = strToU8(
      '# Tema base Nodular\n\nModifica name in nodular.theme.json con un identificativo unico (lettere minuscole, numeri e trattini). Personalizza templates, components, partials e assets, poi crea uno ZIP e caricalo nella sezione Temi. Il manifest può essere nella radice o in una singola cartella.\n\nMantieni layout:default e page:default. Usa {{ content_for_head | raw }} nel layout per caricare CSS e script del tema. Le risorse CSS e gli script globali devono essere elencati in assets. I componenti possono dichiarare il proprio script.\n\nIl codice JavaScript del tema viene eseguito nel browser. Carica soltanto codice che controlli. Includi nel manifest tutti i componenti richiamati dalle pagine del sito. Le personalizzazioni dell’admin sono salvate separatamente per ciascun tema.\n',
    )
    return Buffer.from(zipSync(files, { level: 6 }))
  }

  listFiles() {
    const theme = this.active
    const manifest = theme.registry.theme()!
    const files: ThemeFileDescriptor[] = []
    const scripts = new Set(manifest.templates.map((template) => template.script))
    for (const path of new Set(manifest.assets ?? [])) {
      if (scripts.has(path)) continue
      if (!['.css', '.js'].includes(extname(path))) continue
      files.push({
        id: `asset:${path}`,
        path,
        language: path.endsWith('.css') ? 'css' : 'javascript',
      })
    }
    for (const template of manifest.templates) {
      if (template.type !== 'component' || !template.script) continue
      files.push({
        id: template.name,
        path: template.script,
        language: 'javascript',
        component: template.name.slice('component:'.length),
      })
    }
    return { themeId: theme.id, files }
  }

  async readFile(themeId: string, fileId: string): Promise<EditableThemeFile> {
    const theme = this.active
    if (theme.id !== themeId)
      throw new ThemeConflictError('Il tema attivo è cambiato. Ricarica la pagina.')
    const file = this.listFiles().files.find((file) => file.id === fileId)
    if (!file)
      throw new ThemeValidationError('File CSS o JavaScript non disponibile nel tema attivo')
    const source = file.component
      ? theme.components.get(file.component).scriptSource
      : (await this.readAssetBytes(theme.id, theme.root, file.path)).toString('utf8')
    return this.editableFile(theme.id, file, source)
  }

  async saveFile(
    themeId: string,
    fileId: string,
    source: string,
    expectedVersion: string,
  ): Promise<EditableThemeFile> {
    if (this.busy) throw new ThemeConflictError('Operazione sui temi già in corso')
    this.busy = true
    try {
      const theme = this.active
      const file = await this.readFile(themeId, fileId)
      if (file.version !== expectedVersion)
        throw new ThemeConflictError('Il file è stato modificato. Ricaricalo prima di salvare.')
      if (file.component) {
        const current = theme.components.get(file.component)
        // Include il controllo della versione dopo eventuali modifiche dall’editor Componenti.
        if (this.editableFile(theme.id, file, current.scriptSource).version !== expectedVersion)
          throw new ThemeConflictError('Lo script è stato modificato da un altro editor.')
        await theme.components.saveScript(file.component, source, current.version)
      } else {
        const destination = this.assetOverridePath(theme.id, file.path)
        await mkdir(dirname(destination), { recursive: true })
        const temporary = `${destination}.${randomUUID()}.tmp`
        await writeFile(temporary, source, { flag: 'wx' })
        await rename(temporary, destination)
      }
      return this.editableFile(theme.id, file, source)
    } catch (error) {
      if (error instanceof ComponentConflictError)
        throw new ThemeConflictError('Lo script è stato modificato da un altro editor.')
      throw error
    } finally {
      this.busy = false
    }
  }

  private editableFile(
    themeId: string,
    file: ThemeFileDescriptor,
    source: string,
  ): EditableThemeFile {
    return {
      id: file.id,
      path: file.path,
      language: file.language,
      ...(file.component ? { component: file.component } : {}),
      themeId,
      source,
      version: createHash('sha256')
        .update(JSON.stringify([themeId, file.id, source]))
        .digest('hex'),
    }
  }

  private assetOverridePath(themeId: string, path: string): string {
    return join(this.data, 'theme-overrides', themeId, 'files', safePath(path))
  }

  private async readAssetBytes(themeId: string, root: string, path: string): Promise<Buffer> {
    try {
      return await readFile(this.assetOverridePath(themeId, path))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return readFile(join(root, safePath(path)))
    }
  }

  async componentScript(id: string, name: string): Promise<string> {
    const theme = this.active.id === id ? this.active : await this.build(id)
    const component = theme.components.get(name)
    if (!component.scriptSource) throw new ThemeValidationError('Script non disponibile')
    return component.scriptSource
  }

  async asset(id: string, path: string): Promise<{ bytes: Buffer; type: string }> {
    safePath(path)
    const root = (await this.folders()).get(id)
    if (!root) throw new ThemeValidationError('Tema non trovato')
    const manifest = manifestFrom(
      JSON.parse(await readFile(join(root, 'nodular.theme.json'), 'utf8')),
    )
    const allowed = new Set(manifest.assets ?? [])
    for (const template of manifest.templates) if (template.script) allowed.add(template.script)
    if (!allowed.has(path)) throw new ThemeValidationError('Risorsa non dichiarata nel manifest')
    const component = manifest.templates.find(
      (template) => template.type === 'component' && template.script === path,
    )
    let bytes: Buffer
    if (component) {
      const runtime = this.active.id === id ? this.active : await this.build(id)
      bytes = Buffer.from(
        runtime.components.get(component.name.slice('component:'.length)).scriptSource,
      )
    } else {
      bytes = await this.readAssetBytes(id, root, path)
    }
    const types: Record<string, string> = {
      '.css': 'text/css',
      '.js': 'text/javascript',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
    }
    return {
      bytes,
      type: types[extname(path).toLowerCase()] ?? 'application/octet-stream',
    }
  }

  private async folders(): Promise<Map<string, string>> {
    const result = new Map<string, string>()
    for (const directory of [this.builtIn, join(this.data, 'themes')]) {
      try {
        for (const entry of await readdir(directory, { withFileTypes: true })) {
          if (!entry.isDirectory() || !/^[a-z][a-z0-9-]{0,63}$/.test(entry.name)) continue
          if (result.has(entry.name))
            throw new ThemeValidationError(`Tema duplicato: ${entry.name}`)
          result.set(entry.name, join(directory, entry.name))
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    }
    return result
  }

  private async build(id: string): Promise<ThemeRuntime> {
    const root = (await this.folders()).get(id)
    if (!root) throw new ThemeValidationError('Tema non trovato')
    return this.prepare(id, root)
  }

  private async prepare(id: string, root: string): Promise<ThemeRuntime> {
    const manifest = manifestFrom(
      JSON.parse(await readFile(join(root, 'nodular.theme.json'), 'utf8')),
    )
    const registry = await loadTheme(pathToFileURL(join(root, 'nodular.theme.json')))
    const liquid = new LiquidRenderer(registry)
    for (const source of registry.list()) liquid.validate(source.source)
    const overrides = id === 'starter' ? this.data : join(this.data, 'theme-overrides', id)
    const scope = id === 'starter' ? '' : id
    const templates = new TemplateWorkspace(
      registry,
      liquid,
      pathToFileURL(join(overrides, 'templates')),
      scope,
    )
    const components = new ComponentWorkspace(
      registry,
      liquid,
      pathToFileURL(join(overrides, 'components')),
      scope,
    )
    await templates.load()
    await components.load()
    const scripts = new Set(manifest.templates.map((template) => template.script))
    const head: string[] = []
    for (const asset of manifest.assets ?? []) {
      await this.readAssetBytes(id, root, asset)
      const url = `/api/public/v1/themes/${encodeURIComponent(id)}/assets/${asset.split('/').map(encodeURIComponent).join('/')}`
      if (asset.endsWith('.css')) head.push(`<link rel="stylesheet" href="${url}">`)
      if (asset.endsWith('.js') && !scripts.has(asset))
        head.push(`<script type="module" src="${url}"></script>`)
    }
    return {
      id,
      root,
      registry,
      liquid,
      renderer: new PageRenderer(
        liquid,
        `/api/public/v1/themes/${encodeURIComponent(id)}/components`,
      ),
      templates,
      components,
      head: head.join('\n'),
    }
  }
}
