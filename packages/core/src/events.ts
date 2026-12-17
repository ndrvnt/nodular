import type { OutboxEvent } from '@nodular/storage'

import { createEntityId } from './ids.js'

export interface DomainEventMap {
  'content.updated': {
    readonly contentId: string
    readonly revisionId: string
  }
  'content.published': {
    readonly contentId: string
    readonly revisionId: string
    readonly locale: string
  }
  'content.deleted': {
    readonly contentId: string
  }
}

export type EventHandler<T> = (payload: T) => void | Promise<void>

export class EventBus<Events extends object> {
  private readonly handlers = new Map<keyof Events, Set<EventHandler<unknown>>>()

  subscribe<K extends keyof Events>(event: K, handler: EventHandler<Events[K]>): () => void {
    const handlers = this.handlers.get(event) ?? new Set<EventHandler<unknown>>()
    handlers.add(handler as EventHandler<unknown>)
    this.handlers.set(event, handlers)

    return () => handlers.delete(handler as EventHandler<unknown>)
  }

  async publish<K extends keyof Events>(event: K, payload: Events[K]): Promise<void> {
    const handlers = this.handlers.get(event)
    if (!handlers) return

    for (const handler of handlers) {
      await handler(payload)
    }
  }
}

export function toOutboxEvent<K extends keyof DomainEventMap>(
  type: K,
  aggregateId: string,
  payload: DomainEventMap[K],
): OutboxEvent {
  return {
    id: createEntityId(),
    type: String(type),
    aggregateId,
    payload,
    occurredAt: new Date(),
  }
}
