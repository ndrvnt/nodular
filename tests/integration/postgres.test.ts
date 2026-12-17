import { fileURLToPath } from 'node:url'

import postgres from 'postgres'
import { GenericContainer } from 'testcontainers'
import { describe, expect, it } from 'vitest'

import { migrateDatabase } from '../../packages/storage-postgres/src/migrate.js'

const runIntegration = process.env.RUN_INTEGRATION_TESTS === '1'

describe.skipIf(!runIntegration)('PostgreSQL integration', () => {
  it('avvia un container PostgreSQL', async () => {
    const container = await new GenericContainer('postgres:16-alpine')
      .withEnvironment({
        POSTGRES_DB: 'nodular_test',
        POSTGRES_USER: 'nodular',
        POSTGRES_PASSWORD: 'nodular',
      })
      .withExposedPorts(5432)
      .start()

    const client = postgres({
      host: container.getHost(),
      port: container.getMappedPort(5432),
      database: 'nodular_test',
      username: 'nodular',
      password: 'nodular',
    })

    try {
      const migrations = await migrateDatabase(
        client,
        fileURLToPath(new URL('../../packages/storage-postgres/drizzle/', import.meta.url)),
      )
      const [table] = await client<{ name: string | null }[]>`
        SELECT to_regclass('public.content_entries') AS name
      `

      expect(migrations).toContain('0000_initial.sql')
      expect(table?.name).toBe('content_entries')
    } finally {
      await client.end()
      await container.stop()
    }
  })
})
