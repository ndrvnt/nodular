import type { OutboxEvent, OutboxRepository } from '@nodular/storage'

export interface OutboxPublisher {
  publish(event: OutboxEvent): Promise<void>
}

export class OutboxDispatcher {
  public constructor(
    private readonly repository: OutboxRepository,
    private readonly publisher: OutboxPublisher,
    private readonly batchSize = 100,
  ) {}

  async dispatchOnce(): Promise<number> {
    const events = await this.repository.listUnpublished(this.batchSize)

    for (const event of events) {
      await this.publisher.publish(event)
      await this.repository.markPublished(event.id, new Date())
    }

    return events.length
  }
}
