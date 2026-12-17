import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { describe, expect, it } from 'vitest'

import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'
import { ContentTypeRegistry } from '@nodular/content'
import { Type } from '@sinclair/typebox'

import { registerContentTypeRoutes } from './content-types.js'

describe('admin content type definitions', () => {
  it('espone un contratto UI autenticato senza lo schema TypeBox interno', async () => {
    const app = Fastify()
    await app.register(cookie)
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    const registry = new ContentTypeRegistry().register({
      name: 'article',
      version: 2,
      localized: true,
      public: true,
      fields: [
        { name: 'title', type: 'text', required: true },
        {
          name: 'kind',
          type: 'select',
          schema: Type.Union([Type.Literal('news'), Type.Literal('guide')]),
        },
        { name: 'tags', type: 'multiSelect', options: ['cms', 'node'] },
      ],
    })
    registerContentTypeRoutes(app, registry, auth)

    const session = await auth.createSession('admin@example.com', 60)
    const response = await app.inject({
      method: 'GET',
      url: '/api/admin/v1/content/types',
      headers: { cookie: `nodular_session=${session.id}` },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      {
        name: 'article',
        version: 2,
        localized: true,
        public: true,
        fields: [
          { name: 'title', type: 'text', required: true },
          { name: 'kind', type: 'select', options: ['news', 'guide'] },
          { name: 'tags', type: 'multiSelect', options: ['cms', 'node'] },
        ],
      },
    ])

    await app.close()
  })
})
