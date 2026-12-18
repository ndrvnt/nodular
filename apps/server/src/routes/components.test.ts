import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import { describe, expect, it } from 'vitest'

import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'
import { LiquidRenderer, PageRenderer, TemplateRegistry } from '@nodular/renderer'

import { ComponentWorkspace } from '../component-workspace.js'
import { registerComponentRoutes } from './components.js'

describe('component routes', () => {
  it('protects creation, persists changes and serves the current script', async () => {
    const root = await mkdtemp(join(tmpdir(), 'nodular-component-test-'))
    try {
      const app = Fastify()
      await app.register(cookie)
      const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
      const registry = new TemplateRegistry().register({
        manifest: {
          name: 'component:counter',
          type: 'component',
          file: 'counter.liquid',
          script: 'counter.js',
        },
        source: '<button>+</button>',
        scriptSource: 'document.body.dataset.ready = "yes"',
      })
      const workspace = new ComponentWorkspace(
        registry,
        new LiquidRenderer(registry),
        pathToFileURL(`${root}/`),
      )
      registerComponentRoutes(app, auth, registry, workspace)
      expect((await app.inject('/api/admin/v1/components')).statusCode).toBe(401)
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/api/admin/v1/components',
            payload: { name: 'new', source: '<p>new</p>', scriptSource: '' },
          })
        ).statusCode,
      ).toBe(401)
      const session = await auth.createSession('admin@example.com', 60)
      const headers = { cookie: `nodular_session=${session.id}` }
      const catalog = await app.inject({
        url: '/api/admin/v1/components',
        headers,
      })
      expect(catalog.json()).toEqual([{ name: 'counter' }])
      const script = await app.inject('/api/public/v1/components/counter.js')
      expect(script.statusCode).toBe(200)
      expect(script.body).toContain('dataset.ready')
      expect((await app.inject('/api/public/v1/components/unknown.js')).statusCode).toBe(404)

      const original = await app.inject({ url: '/api/admin/v1/components/counter', headers })
      const edited = await app.inject({
        method: 'PUT',
        url: '/api/admin/v1/components/counter',
        headers,
        payload: {
          source: '<button>Edited</button>',
          scriptSource: '',
          expectedVersion: original.json().version,
        },
      })
      expect(edited.statusCode).toBe(200)
      expect((await app.inject('/api/public/v1/components/counter.js')).statusCode).toBe(404)
      const invalid = await app.inject({
        method: 'PUT',
        url: '/api/admin/v1/components/counter',
        headers,
        payload: {
          source: '{% if %}',
          scriptSource: '',
          expectedVersion: edited.json().version,
        },
      })
      expect(invalid.statusCode).toBe(400)
      expect(workspace.get('counter').source).toBe('<button>Edited</button>')

      const created = await app.inject({
        method: 'POST',
        url: '/api/admin/v1/components',
        headers,
        payload: {
          name: 'new',
          source: '<p>{{ page.title }}</p>',
          scriptSource: 'console.log("new")',
        },
      })
      expect(created.statusCode).toBe(201)
      expect(
        (
          await app.inject({
            method: 'POST',
            url: '/api/admin/v1/components',
            headers,
            payload: { name: 'new', source: '<p>dup</p>', scriptSource: '' },
          })
        ).statusCode,
      ).toBe(409)
      const updated = await app.inject({
        method: 'PUT',
        url: '/api/admin/v1/components/new',
        headers,
        payload: {
          source: '<p>Updated</p>',
          scriptSource: 'console.log("updated")',
          expectedVersion: created.json().version,
        },
      })
      expect(updated.statusCode).toBe(200)
      expect(
        (
          await app.inject({
            method: 'PUT',
            url: '/api/admin/v1/components/new',
            headers,
            payload: {
              source: '<p>stale</p>',
              scriptSource: '',
              expectedVersion: created.json().version,
            },
          })
        ).statusCode,
      ).toBe(409)
      expect((await app.inject('/api/public/v1/components/new.js')).body).toContain('updated')
      const restoredRegistry = new TemplateRegistry()
        .register({
          manifest: { name: 'layout', type: 'layout', file: 'layout' },
          source: '<body>{{ content | raw }}</body>',
        })
        .register({
          manifest: { name: 'page', type: 'page', file: 'page' },
          source: '[[component:new]]',
        })
        .register({
          manifest: { name: 'component:counter', type: 'component', file: 'counter.liquid' },
          source: '<button>+</button>',
        })
      const restored = new ComponentWorkspace(
        restoredRegistry,
        new LiquidRenderer(restoredRegistry),
        pathToFileURL(`${root}/`),
      )
      await writeFile(join(root, '._footer.json'), Buffer.from([0, 5, 22, 7]))
      await restored.load()
      expect(restored.get('new').source).toBe('<p>Updated</p>')
      expect(restored.get('counter').source).toBe('<button>Edited</button>')
      const html = await new PageRenderer(new LiquidRenderer(restoredRegistry)).render({
        layout: 'layout',
        page: 'page',
        tree: [],
        context: {},
      })
      expect(html).toContain('<p>Updated</p>')
      await app.close()
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
})
