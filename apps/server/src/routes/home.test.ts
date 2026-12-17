import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'

import { ContentTypeRegistry, InMemoryContentService } from '@nodular/content'

import { registerHomeRoute } from './home.js'

function createService(): InMemoryContentService {
  const registry = new ContentTypeRegistry().register({
    name: 'page',
    version: 1,
    localized: true,
    public: true,
    fields: [{ name: 'title', type: 'text', required: true }],
  })
  return new InMemoryContentService(registry, {
    defaultLocale: 'it-IT',
    fallbackLocales: ['en-US'],
  })
}

describe('public home route', () => {
  it('redirects the root to the selected home page', async () => {
    const app = Fastify()
    const service = createService()
    const page = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'home',
      document: { title: 'Home' },
    })
    service.transition(page.entry.id, 'it-IT', 'review', 1)
    service.transition(page.entry.id, 'it-IT', 'published', 1)
    service.setHome(page.entry.id, 'it-IT')
    registerHomeRoute(app, service, 'it-IT', async () => '<html>home</html>')

    const response = await app.inject({ method: 'GET', url: '/' })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('<html>home</html>')
    await app.close()
  })

  it('returns 404 when no home is configured', async () => {
    const app = Fastify()
    registerHomeRoute(app, createService(), 'it-IT', async () => '<html>home</html>')

    const response = await app.inject({ method: 'GET', url: '/' })

    expect(response.statusCode).toBe(404)
    expect(response.json().code).toBe('HOME_NOT_CONFIGURED')
    await app.close()
  })

  it('restituisce JSON quando il rendering della home fallisce', async () => {
    const app = Fastify()
    const service = createService()
    const page = service.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'home',
      document: { title: 'Home' },
    })
    service.transition(page.entry.id, 'it-IT', 'review', 1)
    service.transition(page.entry.id, 'it-IT', 'published', 1)
    service.setHome(page.entry.id, 'it-IT')
    registerHomeRoute(app, service, 'it-IT', async () => {
      throw new Error('renderer failed')
    })

    const response = await app.inject({ method: 'GET', url: '/' })

    expect(response.statusCode).toBe(500)
    expect(response.json().code).toBe('HOME_RENDER_FAILED')
    await app.close()
  })
})
