import { randomBytes } from 'node:crypto'

import type { FastifyInstance } from 'fastify'
import { Type } from '@sinclair/typebox'
import type { AuthService } from '@nodular/auth'
import { ContentNotFoundError, type ContentOperations } from '@nodular/content'
import { PreviewTokenService } from '@nodular/renderer'

import { requireSession } from './auth.js'
import type { RenderContentPage } from './public-content.js'

export function registerPreviewRoutes(
  app: FastifyInstance,
  service: ContentOperations,
  auth: AuthService,
  renderPage: RenderContentPage,
): void {
  const tokens = new PreviewTokenService(
    process.env.PREVIEW_SECRET ?? randomBytes(32).toString('hex'),
  )
  const guard = { preHandler: requireSession(auth) }
  const params = Type.Object({ id: Type.String({ format: 'uuid' }) })
  const query = Type.Object({ locale: Type.String({ minLength: 1, maxLength: 16 }) })

  app.post<{ Params: { id: string }; Body: { locale: string } }>(
    '/api/admin/v1/content/page/:id/preview',
    { ...guard, schema: { params, body: query } },
    async (request, reply) => {
      reply.header('cache-control', 'no-store')
      try {
        const snapshot = await service.get(request.params.id, request.body.locale)
        if (snapshot.entry.type !== 'page') return reply.code(404).send({ code: 'PAGE_NOT_FOUND' })
        const path = `/api/admin/v1/preview/${snapshot.entry.id}`
        const expiresAt = Date.now() + 15 * 60 * 1000
        const token = tokens.sign({
          path: `${path}?locale=${encodeURIComponent(request.body.locale)}`,
          expiresAt,
          subject: request.nodularUserId!,
        })
        return {
          url: `${path}?locale=${encodeURIComponent(request.body.locale)}&token=${encodeURIComponent(token)}`,
          expiresAt: new Date(expiresAt).toISOString(),
        }
      } catch (error) {
        if (error instanceof ContentNotFoundError)
          return reply.code(404).send({ code: 'PAGE_NOT_FOUND' })
        throw error
      }
    },
  )

  app.get<{ Params: { id: string }; Querystring: { locale: string; token: string } }>(
    '/api/admin/v1/preview/:id',
    {
      ...guard,
      schema: {
        params,
        querystring: Type.Object({
          locale: Type.String({ minLength: 1, maxLength: 16 }),
          token: Type.String({ maxLength: 2048 }),
        }),
      },
    },
    async (request, reply) => {
      reply
        .header('cache-control', 'no-store')
        .header('x-robots-tag', 'noindex, nofollow')
        .header('referrer-policy', 'no-referrer')
      const payload = tokens.verify(request.query.token)
      const path = `/api/admin/v1/preview/${request.params.id}?locale=${encodeURIComponent(request.query.locale)}`
      if (!payload || payload.path !== path || payload.subject !== request.nodularUserId)
        return reply.code(403).send({ code: 'INVALID_PREVIEW_TOKEN' })
      try {
        const snapshot = await service.get(request.params.id, request.query.locale)
        if (snapshot.entry.type !== 'page') return reply.code(404).send({ code: 'PAGE_NOT_FOUND' })
        return reply.type('text/html; charset=utf-8').send(await renderPage(snapshot))
      } catch (error) {
        if (error instanceof ContentNotFoundError)
          return reply.code(404).send({ code: 'PAGE_NOT_FOUND' })
        throw error
      }
    },
  )
}
