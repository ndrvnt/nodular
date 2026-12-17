import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { describe, expect, it } from 'vitest'

import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'
import { ContentTypeRegistry, InMemoryContentService } from '@nodular/content'

import { registerContentRoutes } from './content.js'

describe('admin content authorization', () => {
  it('requires an authenticated session for content operations', async () => {
    const app = Fastify()
    await app.register(cookie)
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    const registry = new ContentTypeRegistry().register({
      name: 'page',
      version: 1,
      localized: true,
      public: true,
      fields: [],
    })
    registerContentRoutes(
      app,
      new InMemoryContentService(registry, { defaultLocale: 'it-IT' }),
      auth,
    )

    const unauthenticated = await app.inject({
      method: 'GET',
      url: '/api/admin/v1/content/page',
    })
    expect(unauthenticated.statusCode).toBe(401)

    const session = await auth.createSession('admin@example.com', 60)
    const authenticated = await app.inject({
      method: 'GET',
      url: '/api/admin/v1/content/page',
      headers: { cookie: `nodular_session=${session.id}` },
    })
    expect(authenticated.statusCode).toBe(200)
    expect(authenticated.json()).toEqual([])

    await app.close()
  })

  it('espone autosave, workflow, localizzazioni e cronologia revisioni', async () => {
    const app = Fastify()
    await app.register(cookie)
    const canonicalUserId = '018f2b48-7b6d-7c4c-9d4f-1c4cbfd6f4a1'
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore(), {
      resolve: () => canonicalUserId,
    })
    const registry = new ContentTypeRegistry().register({
      name: 'page',
      version: 1,
      localized: true,
      public: true,
      fields: [{ name: 'title', type: 'text', required: true }],
    })
    registerContentRoutes(
      app,
      new InMemoryContentService(registry, { defaultLocale: 'it-IT' }),
      auth,
    )

    const session = await auth.createSession('admin@example.com', 60)
    const headers = { cookie: `nodular_session=${session.id}` }
    const createdResponse = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/content/page',
      headers,
      payload: {
        locale: 'it-IT',
        slug: 'home',
        document: { title: 'Home' },
      },
    })
    expect(createdResponse.statusCode).toBe(201)
    const created = createdResponse.json() as {
      entry: { id: string }
      localization: { version: number }
      revision: { id: string; createdBy?: string }
    }
    expect(created.revision.createdBy).toBe(canonicalUserId)

    const autosave = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${created.entry.id}/autosave`,
      headers,
      payload: {
        locale: 'it-IT',
        expectedVersion: 1,
        document: { title: 'Home autosalvata' },
      },
    })
    expect(autosave.statusCode).toBe(200)
    expect(autosave.json().baseVersion).toBe(1)

    const review = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${created.entry.id}/transition`,
      headers,
      payload: { locale: 'it-IT', status: 'review', expectedVersion: 1 },
    })
    expect(review.statusCode).toBe(200)
    expect(review.json().localization.status).toBe('review')

    const published = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${created.entry.id}/transition`,
      headers,
      payload: { locale: 'it-IT', status: 'published', expectedVersion: 1 },
    })
    expect(published.statusCode).toBe(200)
    expect(published.json().localization.status).toBe('published')

    const home = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${created.entry.id}/home`,
      headers,
      payload: { locale: 'it-IT' },
    })
    expect(home.statusCode).toBe(200)
    expect(home.json().localization.isHome).toBe(true)

    const updated = await app.inject({
      method: 'PATCH',
      url: `/api/admin/v1/content/page/${created.entry.id}`,
      headers,
      payload: {
        locale: 'it-IT',
        expectedVersion: 1,
        document: { title: 'Home aggiornata' },
      },
    })
    expect(updated.statusCode).toBe(200)
    expect(updated.json().localization.version).toBe(2)

    const localization = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${created.entry.id}/localizations`,
      headers,
      payload: {
        locale: 'en-US',
        slug: 'home-en',
        document: { title: 'Home' },
      },
    })
    expect(localization.statusCode).toBe(201)

    const localizations = await app.inject({
      method: 'GET',
      url: `/api/admin/v1/content/page/${created.entry.id}/localizations`,
      headers,
    })
    expect(localizations.statusCode).toBe(200)
    expect(localizations.json()).toHaveLength(2)

    const revisions = await app.inject({
      method: 'GET',
      url: `/api/admin/v1/content/page/${created.entry.id}/revisions?locale=it-IT`,
      headers,
    })
    expect(revisions.statusCode).toBe(200)
    expect(revisions.json()).toHaveLength(2)
    expect(created.localization.version).toBe(1)

    const restored = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${created.entry.id}/revisions/${created.revision.id}/restore`,
      headers,
      payload: { locale: 'it-IT', expectedVersion: 2 },
    })
    expect(restored.statusCode).toBe(200)
    expect(restored.json().localization.status).toBe('draft')
    expect(restored.json().localization.version).toBe(3)
    expect(restored.json().revision.document.title).toBe('Home')

    const scheduledResponse = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/content/page',
      headers,
      payload: { locale: 'it-IT', slug: 'scheduled', document: { title: 'Scheduled' } },
    })
    const scheduled = scheduledResponse.json() as { entry: { id: string } }
    await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${scheduled.entry.id}/transition`,
      headers,
      payload: { locale: 'it-IT', status: 'review', expectedVersion: 1 },
    })
    const scheduleAt = new Date(Date.now() + 60_000).toISOString()
    const schedule = await app.inject({
      method: 'POST',
      url: `/api/admin/v1/content/page/${scheduled.entry.id}/transition`,
      headers,
      payload: {
        locale: 'it-IT',
        status: 'scheduled',
        expectedVersion: 1,
        scheduledAt: scheduleAt,
      },
    })
    expect(schedule.statusCode).toBe(200)
    expect(schedule.json().localization.status).toBe('scheduled')
    expect(schedule.json().localization.scheduledAt).toBe(scheduleAt)

    await app.close()
  })
})
