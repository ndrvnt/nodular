import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { describe, expect, it } from 'vitest'

import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'

import { registerAuthRoutes } from './auth.js'

describe('admin authentication routes', () => {
  it('logs in with a one-time invite token and restores the session', async () => {
    const app = Fastify()
    await app.register(cookie)
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    registerAuthRoutes(app, auth)

    const invitation = await auth.createInvite('admin@example.com', 60)
    const login = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/auth/login',
      payload: { token: invitation.token },
    })

    expect(login.statusCode).toBe(200)
    expect(login.json()).toMatchObject({ userId: 'admin@example.com' })

    const setCookie = login.headers['set-cookie']
    expect(setCookie).toBeDefined()
    const cookieHeader = Array.isArray(setCookie)
      ? setCookie[0]?.split(';')[0]
      : setCookie?.split(';')[0]
    expect(cookieHeader).toMatch(/^nodular_session=/)

    const session = await app.inject({
      method: 'GET',
      url: '/api/admin/v1/auth/session',
      headers: { cookie: cookieHeader },
    })
    expect(session.statusCode).toBe(200)
    expect(session.json()).toMatchObject({ userId: 'admin@example.com' })

    const replay = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/auth/login',
      payload: { token: invitation.token },
    })
    expect(replay.statusCode).toBe(401)

    await app.close()
  })
})
