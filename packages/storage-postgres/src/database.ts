import postgres, { type Sql } from 'postgres'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { UnitOfWork } from '@nodular/storage'

import * as schema from './schema.js'

export type NodularDatabase = PostgresJsDatabase<typeof schema>

export interface PostgresConnection {
  readonly client: Sql
  readonly db: NodularDatabase
  close(): Promise<void>
}

export function createPostgresConnection(connectionString: string): PostgresConnection {
  const client = postgres(connectionString)
  const db = drizzle(client, { schema })

  return {
    client,
    db,
    close: () => client.end(),
  }
}

export class PostgresUnitOfWork implements UnitOfWork<NodularDatabase> {
  public constructor(private readonly db: NodularDatabase) {}

  async run<T>(work: (transaction: NodularDatabase) => Promise<T>): Promise<T> {
    return this.db.transaction(async (transaction) => {
      // Drizzle gestisce commit e rollback in base all’esito della callback.
      return work(transaction as unknown as NodularDatabase)
    })
  }
}
