import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { describe, expect, it } from 'vitest'

import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'

import { createSiteContext, normalizeSiteTimezone, registerSiteRoutes } from './site.js'

describe('admin site context', () => {
  it('espone locale, fallback e fuso solo a una sessione autenticata', async () => {
    const app = Fastify()
    await app.register(cookie)
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    const context = createSiteContext({
      defaultLocale: 'it-IT',
      fallbackLocales: ['en-US'],
      timezone: 'Europe/Rome',
    })
    registerSiteRoutes(app, auth, context)

    const unauthenticated = await app.inject({
      method: 'GET',
      url: '/api/admin/v1/site/context',
    })
    expect(unauthenticated.statusCode).toBe(401)

    const session = await auth.createSession('admin@example.com', 60)
    const authenticated = await app.inject({
      method: 'GET',
      url: '/api/admin/v1/site/context',
      headers: { cookie: `nodular_session=${session.id}` },
    })
    expect(authenticated.statusCode).toBe(200)
    expect(authenticated.json()).toEqual(context)

    await app.close()
  })

  it('rifiuta un fuso non riconosciuto', () => {
    expect(() => normalizeSiteTimezone('Not/A-Timezone')).toThrow('Invalid site timezone')
  })
})
