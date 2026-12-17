export const pluginApiVersion = '1.0.0' as const

export type Permission =
  | 'content:read'
  | 'content:write'
  | 'content:publish'
  | 'media:read'
  | 'media:write'
  | 'network:external'
  | 'plugin:manage'
  | 'admin:content-editor'
  | 'admin:dashboard'
  | 'admin:sidebar'
  | 'admin:settings'

export type AdminExtensionSlot =
  'admin:sidebar' | 'admin:dashboard' | 'admin:content-editor' | 'admin:settings'

export interface PluginRegistrationApi {
  addFunction(name: string, handler: (...args: readonly unknown[]) => unknown): void
  addRoute(route: {
    readonly method: string
    readonly path: string
    readonly handler: unknown
  }): void
  addAdminExtension(extension: {
    readonly id: string
    readonly slot: AdminExtensionSlot
    readonly module: string
  }): void
  addMigration(migration: { readonly id: string; readonly up: unknown }): void
}

export interface PluginManifest {
  readonly name: string
  readonly version: string
  readonly nodular: {
    readonly pluginApiVersion: string
    readonly adminApiVersion?: string
    readonly permissions?: readonly Permission[]
    readonly adminExtensions?: readonly AdminExtensionSlot[]
  }
}

export interface PluginContext {
  readonly manifest: PluginManifest
  readonly api: PluginRegistrationApi
}

export interface NodularPlugin {
  readonly manifest: PluginManifest
  register(context: PluginContext): void | Promise<void>
}
