import type { FastifyInstance } from 'fastify'
import type { FastifyReply, FastifyRequest } from 'fastify'

import {
  ContentNotFoundError,
  type ContentOperations,
  type ContentSnapshot,
} from '@nodular/content'

export type RenderContentPage = (page: ContentSnapshot) => Promise<string>

async function servePage(
  request: FastifyRequest,
  reply: FastifyReply,
  contentService: ContentOperations,
  renderPage: RenderContentPage,
  locale: string,
  slug: string,
) {
  try {
    const page = await contentService.getPublic('page', locale, slug)
    const html = await renderPage(page)
    return reply.type('text/html; charset=utf-8').send(html)
  } catch (error) {
    if (error instanceof ContentNotFoundError) {
      return reply.code(404).send({ code: 'PAGE_NOT_FOUND', message: 'Page not found' })
    }
    request.log.error({ err: error }, 'Unable to render public page')
    return reply.code(500).send({ code: 'PAGE_RENDER_FAILED', message: 'Unable to render page' })
  }
}

export function registerPublicContentRoutes(
  app: FastifyInstance,
  contentService: ContentOperations,
  defaultLocale: string,
  renderPage: RenderContentPage,
): void {
  app.get<{ Params: { slug: string } }>('/:slug', async (request, reply) =>
    servePage(request, reply, contentService, renderPage, defaultLocale, request.params.slug),
  )

  app.get<{ Params: { locale: string; slug: string } }>(
    '/:locale/:slug',
    async (request, reply) => {
      if (request.params.locale === defaultLocale) {
        return reply.redirect(308, `/${encodeURIComponent(request.params.slug)}`)
      }
      return servePage(
        request,
        reply,
        contentService,
        renderPage,
        request.params.locale,
        request.params.slug,
      )
    },
  )
}
