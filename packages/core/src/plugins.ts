import type { NodularPlugin, PluginManifest, PluginRegistrationApi } from '@nodular/plugin-api'

export interface PluginRegistration {
  readonly functions: readonly { readonly name: string; readonly handler: unknown }[]
  readonly routes: readonly {
    readonly method: string
    readonly path: string
    readonly handler: unknown
  }[]
  readonly adminExtensions: readonly {
    readonly id: string
    readonly slot: string
    readonly module: string
  }[]
  readonly migrations: readonly { readonly id: string; readonly up: unknown }[]
}

export interface PluginConfigStore {
  get<T>(pluginName: string): Promise<T | undefined>
  set<T>(pluginName: string, value: T): Promise<void>
}

export interface PluginInstallation {
  readonly name: string
  readonly version: string
  readonly status: 'installed' | 'enabled' | 'disabled'
  readonly integrity?: string
  readonly installedAt: Date
  readonly updatedAt: Date
}

export interface PluginInstallationStore {
  get(name: string): Promise<PluginInstallation | undefined>
  list(): Promise<readonly PluginInstallation[]>
  save(plugin: PluginInstallation): Promise<void>
}

export class PluginRegistry {
  private readonly plugins = new Map<string, NodularPlugin>()
  private readonly registrations = new Map<string, PluginRegistration>()

  register(plugin: NodularPlugin): this {
    if (this.plugins.has(plugin.manifest.name)) {
      throw new Error(`Plugin already registered: ${plugin.manifest.name}`)
    }
    assertCompatible(plugin.manifest)
    this.plugins.set(plugin.manifest.name, plugin)
    return this
  }

  async activate(name: string): Promise<PluginRegistration> {
    const plugin = this.plugins.get(name)
    if (!plugin) throw new Error(`Plugin not found: ${name}`)

    const functions: { name: string; handler: unknown }[] = []
    const routes: { method: string; path: string; handler: unknown }[] = []
    const adminExtensions: { id: string; slot: string; module: string }[] = []
    const migrations: { id: string; up: unknown }[] = []
    const api: PluginRegistrationApi = {
      addFunction: (functionName, handler) => functions.push({ name: functionName, handler }),
      addRoute: (route) => routes.push(route),
      addAdminExtension: (extension) => adminExtensions.push(extension),
      addMigration: (migration) => migrations.push(migration),
    }

    await plugin.register({ manifest: plugin.manifest, api })
    const registration = { functions, routes, adminExtensions, migrations }
    this.registrations.set(name, registration)
    return registration
  }

  get(name: string): NodularPlugin | undefined {
    return this.plugins.get(name)
  }

  list(): readonly PluginManifest[] {
    return [...this.plugins.values()].map((plugin) => plugin.manifest)
  }
}

function assertCompatible(manifest: PluginManifest): void {
  const major = Number.parseInt(manifest.nodular.pluginApiVersion.replace(/^\D*/, ''), 10)
  if (major !== 1) {
    throw new Error(`Unsupported plugin API version: ${manifest.nodular.pluginApiVersion}`)
  }
}
