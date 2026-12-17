import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'

import { ContentTypeRegistry, InMemoryContentService } from '@nodular/content'

import { registerPublicContentRoutes } from './public-content.js'

function createService(): InMemoryContentService {
  const registry = new ContentTypeRegistry().register({
    name: 'page',
    version: 1,
    localized: true,
    public: true,
    fields: [{ name: 'title', type: 'text', required: true }],
  })
  return new InMemoryContentService(registry, { defaultLocale: 'it-IT' })
}

async function createPublishedPage(service: InMemoryContentService): Promise<void> {
  const page = service.create({
    type: 'page',
    locale: 'it-IT',
    slug: 'chi-siamo',
    document: { title: 'Chi siamo' },
  })
  service.transition(page.entry.id, 'it-IT', 'review', 1)
  service.transition(page.entry.id, 'it-IT', 'published', 1)
}

describe('public content URL routes', () => {
  it('serve la locale predefinita senza prefisso lingua', async () => {
    const app = Fastify()
    const service = createService()
    await createPublishedPage(service)
    registerPublicContentRoutes(
      app,
      service,
      'it-IT',
      async (page) => `<h1>${page.revision.document.title}</h1>`,
    )

    const response = await app.inject({ method: 'GET', url: '/chi-siamo' })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('<h1>Chi siamo</h1>')
    await app.close()
  })

  it('canonicalizza il vecchio URL della locale predefinita', async () => {
    const app = Fastify()
    const service = createService()
    registerPublicContentRoutes(app, service, 'it-IT', async () => '<h1>Home</h1>')

    const response = await app.inject({ method: 'GET', url: '/it-IT/chi-siamo' })

    expect(response.statusCode).toBe(308)
    expect(response.headers.location).toBe('/chi-siamo')
    await app.close()
  })
})
