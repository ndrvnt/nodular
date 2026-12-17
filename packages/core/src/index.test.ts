import { describe, expect, it } from 'vitest'

import {
  EventBus,
  OutboxDispatcher,
  ServiceContainer,
  createServiceToken,
  loadConfig,
} from './index.js'

describe('core foundations', () => {
  it('creates singleton, scoped and transient services', () => {
    const singleton = createServiceToken<object>('singleton')
    const scoped = createServiceToken<object>('scoped')
    const transient = createServiceToken<object>('transient')
    const container = new ServiceContainer()

    container
      .register(singleton, () => ({}))
      .register(scoped, () => ({}), 'scoped')
      .register(transient, () => ({}), 'transient')

    const firstScope = container.createScope()
    const secondScope = container.createScope()

    expect(firstScope.resolve(singleton)).toBe(firstScope.resolve(singleton))
    expect(firstScope.resolve(scoped)).toBe(firstScope.resolve(scoped))
    expect(firstScope.resolve(scoped)).not.toBe(secondScope.resolve(scoped))
    expect(firstScope.resolve(transient)).not.toBe(firstScope.resolve(transient))
  })

  it('pubblica eventi e consente unsubscribe', async () => {
    const bus = new EventBus<{ test: { value: number } }>()
    const values: number[] = []
    const unsubscribe = bus.subscribe('test', ({ value }) => {
      values.push(value)
    })

    await bus.publish('test', { value: 1 })
    unsubscribe()
    await bus.publish('test', { value: 2 })

    expect(values).toEqual([1])
  })

  it('carica e valida la configurazione', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      PORT: '3001',
      DATABASE_URL: 'postgres://localhost/nodular',
      REDIS_URL: 'redis://localhost:6379',
      SESSION_SECRET: 'a'.repeat(32),
    })

    expect(config.port).toBe(3001)
    expect(config.nodeEnv).toBe('test')
  })

  it('pubblica gli eventi outbox e li marca come pubblicati', async () => {
    const published: string[] = []
    let marked = ''
    const dispatcher = new OutboxDispatcher(
      {
        append: async () => undefined,
        listUnpublished: async () => [
          {
            id: 'event-1',
            type: 'content.published',
            aggregateId: 'content-1',
            payload: {},
            occurredAt: new Date(),
          },
        ],
        markPublished: async (id) => {
          marked = id
        },
      },
      {
        publish: async (event) => {
          published.push(event.id)
        },
      },
    )

    await expect(dispatcher.dispatchOnce()).resolves.toBe(1)
    expect(published).toEqual(['event-1'])
    expect(marked).toBe('event-1')
  })
})
