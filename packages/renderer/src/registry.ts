import type { ThemeManifest, TemplateSource } from './types.js'

export class TemplateRegistry {
  private readonly templates = new Map<string, TemplateSource>()
  private activeTheme?: ThemeManifest

  registerTheme(theme: ThemeManifest): this {
    this.activeTheme = theme
    return this
  }

  register(source: TemplateSource): this {
    if (this.templates.has(source.manifest.name)) {
      throw new Error(`Template already registered: ${source.manifest.name}`)
    }
    this.templates.set(source.manifest.name, source)
    return this
  }

  replace(source: TemplateSource): this {
    this.templates.set(source.manifest.name, source)
    return this
  }

  get(name: string): TemplateSource {
    const source = this.templates.get(name)
    if (!source) throw new Error(`Template not found: ${name}`)
    return source
  }

  has(name: string): boolean {
    return this.templates.has(name)
  }

  list(): readonly TemplateSource[] {
    return [...this.templates.values()]
  }

  components(): readonly TemplateSource[] {
    return this.list().filter((template) => template.manifest.type === 'component')
  }

  theme(): ThemeManifest | undefined {
    return this.activeTheme
  }

  async readFile(name: string): Promise<string> {
    return this.get(name).source
  }

  readFileSync(name: string): string {
    return this.get(name).source
  }

  async exists(name: string): Promise<boolean> {
    return this.templates.has(name)
  }

  existsSync(name: string): boolean {
    return this.templates.has(name)
  }

  resolve(_root: string, name: string): string {
    return name
  }
}
