import { fileURLToPath } from 'node:url'

import type { app as serverApp } from '../../apps/server/src/index.js'

import { GenericContainer, Wait } from 'testcontainers'
import { expect, it, vi } from 'vitest'

import { createPostgresConnection } from '../../packages/storage-postgres/src/database.js'
import { migrateDatabase } from '../../packages/storage-postgres/src/migrate.js'

it('crea e pubblica con PostgreSQL una pagina HTML e JSON dopo il login tramite invito', async () => {
  const container = await new GenericContainer('postgres:16-alpine')
    .withEnvironment({
      POSTGRES_DB: 'nodular_test',
      POSTGRES_USER: 'nodular',
      POSTGRES_PASSWORD: 'nodular',
    })
    .withExposedPorts(5432)
    .withWaitStrategy(Wait.forLogMessage('database system is ready to accept connections', 2))
    .start()

  const url = `postgres://nodular:nodular@${container.getHost()}:${container.getMappedPort(5432)}/nodular_test`
  const connection = createPostgresConnection(url)
  let app: typeof serverApp | undefined
  try {
    const migrations = await migrateDatabase(
      connection.client,
      fileURLToPath(new URL('../../packages/storage-postgres/drizzle/', import.meta.url)),
    )
    expect(migrations).toContain('0000_initial.sql')
    expect(
      await migrateDatabase(
        connection.client,
        fileURLToPath(new URL('../../packages/storage-postgres/drizzle/', import.meta.url)),
      ),
    ).toEqual([])

    vi.stubEnv('NODE_ENV', 'test')
    vi.stubEnv('CONTENT_STORAGE', 'postgres')
    vi.stubEnv('AUTH_STORAGE', 'memory')
    vi.stubEnv('DATABASE_URL', url)
    ;({ app } = await import('../../apps/server/src/index.js'))

    const invite = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/auth/invites',
      payload: { email: 'editor@example.test' },
    })
    expect(invite.statusCode).toBe(201)
    const login = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/auth/login',
      payload: { token: invite.json().token },
    })
    expect(login.statusCode).toBe(200)
    const cookie = login.cookies.find((item) => item.name === 'nodular_session')!
    const cookies = { [cookie.name]: cookie.value }
    const document = {
      title: 'Pagina PostgreSQL',
      body: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Contenuto persistente.' }] },
        ],
      },
    }
    const created = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/content/page',
      cookies,
      payload: { locale: 'it-IT', slug: 'pagina-postgres', document },
    })
    expect(created.statusCode).toBe(201)
    const snapshot = created.json()
    expect(snapshot).toMatchObject({ localization: { status: 'draft' }, revision: { document } })
    const preview = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${snapshot.entry.id}/preview`,
      cookies,
      payload: { locale: 'it-IT' },
    })
    expect(preview.statusCode).toBe(200)
    const draftHtml = await app.inject({ url: preview.json().url, cookies })
    expect(draftHtml.statusCode).toBe(200)
    expect(draftHtml.body).toContain('<p>Contenuto persistente.</p>')
    const jsonUrl = '/api/public/v1/content/page/it-IT/pagina-postgres'
    expect((await app.inject(jsonUrl)).statusCode).toBe(404)
    expect((await app.inject('/pagina-postgres')).statusCode).toBe(404)

    for (const status of ['review', 'published']) {
      const response = await app.inject({
        method: 'POST',
        url: `/api/admin/v1/content/page/${snapshot.entry.id}/transition`,
        cookies,
        payload: { locale: 'it-IT', status, expectedVersion: snapshot.localization.version },
      })
      expect(response.statusCode).toBe(200)
      expect(response.json()).toMatchObject({ localization: { status } })
    }

    const [persisted] =
      await connection.client`SELECT status, current_revision_id FROM content_localizations WHERE content_id = ${snapshot.entry.id}`
    expect(persisted).toMatchObject({
      status: 'published',
      current_revision_id: snapshot.revision.id,
    })
    const [revision] =
      await connection.client`SELECT document FROM content_revisions WHERE id = ${snapshot.revision.id}`
    expect(revision?.document).toEqual(document)

    for (const locale of ['it-IT', 'en-US']) {
      const json = await app.inject(`/api/public/v1/content/page/${locale}/pagina-postgres`)
      expect(json.statusCode).toBe(200)
      expect(json.headers['content-type']).toContain('application/json')
      expect(json.json()).toMatchObject({
        resolvedLocale: 'it-IT',
        usedFallback: locale === 'en-US',
        revision: { document },
      })
      const html = await app.inject(
        locale === 'it-IT' ? '/pagina-postgres' : '/en-US/pagina-postgres',
      )
      expect(html.statusCode).toBe(200)
      expect(html.headers['content-type']).toContain('text/html')
      expect(html.body).toContain('<title>Pagina PostgreSQL</title>')
      expect(html.body).toContain('<p>Contenuto persistente.</p>')
    }
  } finally {
    await app?.close()
    await connection.close()
    await container.stop()
    vi.unstubAllEnvs()
  }
})
