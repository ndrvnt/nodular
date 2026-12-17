import { asc, eq, isNull } from 'drizzle-orm'

import type {
  AuditEntry,
  AuditRepository,
  OutboxEvent,
  OutboxRepository,
} from '@nodular/storage'

import { auditLogs, outboxEvents } from './schema.js'
import type { NodularDatabase } from './database.js'

export class PostgresOutboxRepository implements OutboxRepository {
  public constructor(private readonly db: NodularDatabase) {}

  async append(event: OutboxEvent): Promise<void> {
    await this.db.insert(outboxEvents).values({
      id: event.id,
      type: event.type,
      aggregateId: event.aggregateId,
      payload: event.payload,
      occurredAt: event.occurredAt,
    })
  }

  async listUnpublished(limit: number): Promise<readonly OutboxEvent[]> {
    const rows = await this.db
      .select()
      .from(outboxEvents)
      .where(isNull(outboxEvents.publishedAt))
      .orderBy(asc(outboxEvents.occurredAt))
      .limit(limit)

    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      aggregateId: row.aggregateId,
      payload: row.payload,
      occurredAt: row.occurredAt,
      ...(row.publishedAt ? { publishedAt: row.publishedAt } : {}),
    }))
  }

  async markPublished(id: string, publishedAt: Date): Promise<void> {
    await this.db
      .update(outboxEvents)
      .set({ publishedAt })
      .where(eq(outboxEvents.id, id))
  }
}

export class PostgresAuditRepository implements AuditRepository {
  public constructor(private readonly db: NodularDatabase) {}

  async append(entry: AuditEntry): Promise<void> {
    const values = {
      id: entry.id,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      createdAt: entry.createdAt,
      ...(entry.actorId ? { actorId: entry.actorId } : {}),
      ...(entry.metadata ? { metadata: entry.metadata } : {}),
    }

    await this.db.insert(auditLogs).values(values)
  }
}
