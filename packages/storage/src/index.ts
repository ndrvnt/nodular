export interface Repository<TEntity, TId = string> {
  findById(id: TId): Promise<TEntity | undefined>
  save(entity: TEntity): Promise<void>
}

export interface UnitOfWork<TTransaction = unknown> {
  run<T>(work: (transaction: TTransaction) => Promise<T>): Promise<T>
}

export interface OutboxEvent {
  readonly id: string
  readonly type: string
  readonly aggregateId: string
  readonly payload: unknown
  readonly occurredAt: Date
  readonly publishedAt?: Date
}

export interface AuditEntry {
  readonly id: string
  readonly actorId?: string
  readonly action: string
  readonly resourceType: string
  readonly resourceId: string
  readonly metadata?: Record<string, unknown>
  readonly createdAt: Date
}

export interface OutboxRepository {
  append(event: OutboxEvent): Promise<void>
  listUnpublished(limit: number): Promise<readonly OutboxEvent[]>
  markPublished(id: string, publishedAt: Date): Promise<void>
}

export interface AuditRepository {
  append(entry: AuditEntry): Promise<void>
}
