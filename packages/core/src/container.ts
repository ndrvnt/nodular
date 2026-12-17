export type ServiceLifetime = 'singleton' | 'scoped' | 'transient'

export type ServiceToken<T> = symbol & { readonly __serviceType?: T }

export function createServiceToken<T>(description: string): ServiceToken<T> {
  return Symbol(description) as ServiceToken<T>
}

type ServiceFactory<T> = (scope: ServiceScope) => T

interface ServiceDefinition<T> {
  readonly factory: ServiceFactory<T>
  readonly lifetime: ServiceLifetime
}

export class ServiceContainer {
  private readonly definitions = new Map<ServiceToken<unknown>, ServiceDefinition<unknown>>()
  private readonly singletons = new Map<ServiceToken<unknown>, unknown>()

  register<T>(
    token: ServiceToken<T>,
    factory: ServiceFactory<T>,
    lifetime: ServiceLifetime = 'singleton',
  ): this {
    if (this.definitions.has(token)) {
      throw new Error(`Service already registered: ${String(token.description)}`)
    }

    this.definitions.set(token, { factory, lifetime })
    return this
  }

  createScope(): ServiceScope {
    return new ServiceScope(this)
  }

  resolve<T>(token: ServiceToken<T>, scope: ServiceScope): T {
    const definition = this.getDefinition(token)

    if (!definition) {
      throw new Error(`Service not registered: ${String(token.description)}`)
    }

    if (definition.lifetime === 'singleton') {
      const existing = this.singletons.get(token)
      if (existing !== undefined) return existing as T

      const instance = definition.factory(scope)
      this.singletons.set(token, instance)
      return instance
    }

    return definition.factory(scope)
  }

  has<T>(token: ServiceToken<T>): boolean {
    return this.definitions.has(token)
  }

  getDefinition<T>(token: ServiceToken<T>): ServiceDefinition<T> | undefined {
    return this.definitions.get(token) as ServiceDefinition<T> | undefined
  }
}

export class ServiceScope {
  private readonly scoped = new Map<ServiceToken<unknown>, unknown>()

  public constructor(private readonly container: ServiceContainer) {}

  resolve<T>(token: ServiceToken<T>): T {
    const definition = this.container.getDefinition(token)

    if (!definition) {
      throw new Error(`Service not registered: ${String(token.description)}`)
    }

    if (definition.lifetime !== 'scoped') {
      return this.container.resolve(token, this)
    }

    const existing = this.scoped.get(token)
    if (existing !== undefined) return existing as T

    const instance = definition.factory(this)
    this.scoped.set(token, instance)
    return instance
  }
}
