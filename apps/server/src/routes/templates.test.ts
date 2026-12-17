import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { describe, expect, it } from 'vitest'

import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'
import { LiquidRenderer, TemplateRegistry } from '@nodular/renderer'

import { registerTemplateRoutes } from './templates.js'
import { TemplateWorkspace } from '../template-workspace.js'

function workspace(directory: URL): TemplateWorkspace {
  const registry = new TemplateRegistry().register({
    manifest: { name: 'page:about', type: 'page', file: 'templates/about.liquid' },
    source: '<h1>{{ page.title }}</h1>',
  })
  return new TemplateWorkspace(registry, new LiquidRenderer(registry), directory)
}

describe('admin template editor', () => {
  it('requires a session, persists edits and detects stale versions', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nodular-template-test-'))
    try {
      const directory = pathToFileURL(`${root}/`)
      const app = Fastify()
      await app.register(cookie)
      const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
      const store = workspace(directory)
      registerTemplateRoutes(app, auth, store)
      expect((await app.inject({ method: 'GET', url: '/api/admin/v1/templates' })).statusCode).toBe(
        401,
      )

      const session = await auth.createSession('admin@example.com', 60)
      const headers = { cookie: `nodular_session=${session.id}` }
      const original = store.list()[0]!
      const saved = await app.inject({
        method: 'PUT',
        url: '/api/admin/v1/templates/page%3Aabout',
        headers,
        payload: { source: '<h2>{{ page.title }}</h2>', expectedVersion: original.version },
      })
      expect(saved.statusCode).toBe(200)
      expect(saved.json().source).toBe('<h2>{{ page.title }}</h2>')

      const conflict = await app.inject({
        method: 'PUT',
        url: '/api/admin/v1/templates/page%3Aabout',
        headers,
        payload: { source: '<h3>old</h3>', expectedVersion: original.version },
      })
      expect(conflict.statusCode).toBe(409)

      const restored = workspace(directory)
      await restored.load()
      expect(restored.list()[0]?.source).toBe('<h2>{{ page.title }}</h2>')
      await app.close()
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
