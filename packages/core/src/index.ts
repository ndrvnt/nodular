import type { PluginManifest } from '@nodular/plugin-api'

export * from './config.js'
export * from './container.js'
export * from './events.js'
export * from './ids.js'
export * from './outbox.js'
export * from './plugins.js'
export * from './secrets.js'

import { loadConfig, type NodularConfig } from './config.js'
import { ServiceContainer } from './container.js'
import { EventBus, type DomainEventMap } from './events.js'

export const coreVersion = '0.1.0' as const

export interface CoreOptions {
  readonly plugins?: readonly PluginManifest[]
  readonly config?: NodularConfig
}

export interface CoreRuntime {
  readonly version: typeof coreVersion
  readonly config: NodularConfig
  readonly plugins: readonly PluginManifest[]
  readonly container: ServiceContainer
  readonly events: EventBus<DomainEventMap>
}

export function createCore(options: CoreOptions = {}): CoreRuntime {
  return {
    version: coreVersion,
    config: options.config ?? loadConfig(),
    plugins: options.plugins ?? [],
    container: new ServiceContainer(),
    events: new EventBus<DomainEventMap>(),
  }
}
