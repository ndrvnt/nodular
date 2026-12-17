import type { FastifyInstance } from 'fastify'

import type { ContentOperations } from '@nodular/content'

import type { RenderContentPage } from './public-content.js'

export function registerHomeRoute(
  app: FastifyInstance,
  contentService: ContentOperations,
  defaultLocale: string,
  renderPage: RenderContentPage,
): void {
  app.get('/', async (request, reply) => {
    try {
      const home = await contentService.getHome('page', defaultLocale)
      if (!home) {
        return reply
          .code(404)
          .send({ code: 'HOME_NOT_CONFIGURED', message: 'Home page not configured' })
      }

      const html = await renderPage(home)
      return reply.type('text/html; charset=utf-8').send(html)
    } catch (error) {
      request.log.error({ err: error }, 'Unable to render the configured home page')
      return reply
        .code(500)
        .type('application/json; charset=utf-8')
        .send({ code: 'HOME_RENDER_FAILED', message: 'Unable to render the home page' })
    }
  })
}
