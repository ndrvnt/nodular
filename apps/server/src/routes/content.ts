import type { FastifyInstance, FastifyReply } from 'fastify'
import { Type } from '@sinclair/typebox'

import {
  ContentNotFoundError,
  type ContentOperations,
  VersionConflictError,
} from '@nodular/content'
import type { AuthService } from '@nodular/auth'

import { requireSession } from './auth.js'

const contentParams = Type.Object({ type: Type.String({ minLength: 1 }) })
const contentIdParams = Type.Object({
  type: Type.String({ minLength: 1 }),
  id: Type.String({ minLength: 1 }),
})
const publicParams = Type.Object({
  type: Type.String({ minLength: 1 }),
  locale: Type.String({ minLength: 2 }),
  slug: Type.String({ minLength: 1 }),
})
const localeQuery = Type.Object({ locale: Type.Optional(Type.String({ minLength: 2 })) })
const document = Type.Record(Type.String(), Type.Unknown())
const createBody = Type.Object({
  locale: Type.String({ minLength: 2 }),
  slug: Type.String({ minLength: 1 }),
  document,
  actorId: Type.Optional(Type.String()),
})
const localizationBody = Type.Object({
  locale: Type.String({ minLength: 2 }),
  slug: Type.String({ minLength: 1 }),
  document,
  actorId: Type.Optional(Type.String()),
})
const updateBody = Type.Object({
  locale: Type.String({ minLength: 2 }),
  document,
  expectedVersion: Type.Integer({ minimum: 1 }),
  actorId: Type.Optional(Type.String()),
})
const slugBody = Type.Object({
  locale: Type.String({ minLength: 2 }),
  slug: Type.String({ minLength: 1 }),
  expectedVersion: Type.Integer({ minimum: 1 }),
})
const transitionBody = Type.Object({
  locale: Type.String({ minLength: 2 }),
  status: Type.Union([
    Type.Literal('draft'),
    Type.Literal('review'),
    Type.Literal('scheduled'),
    Type.Literal('published'),
    Type.Literal('archived'),
  ]),
  expectedVersion: Type.Integer({ minimum: 1 }),
  scheduledAt: Type.Optional(Type.String({ format: 'date-time' })),
})
const homeBody = Type.Object({
  locale: Type.String({ minLength: 2 }),
})
const restoreRevisionBody = Type.Object({
  locale: Type.String({ minLength: 2 }),
  expectedVersion: Type.Integer({ minimum: 1 }),
})

type TypeParams = { type: string }
type ContentIdParams = { type: string; id: string }
type PublicParams = { type: string; locale: string; slug: string }
type LocaleQuery = { locale?: string }
type CreateBody = {
  locale: string
  slug: string
  document: Record<string, unknown>
  actorId?: string
}
type LocalizationBody = {
  locale: string
  slug: string
  document: Record<string, unknown>
  actorId?: string
}
type UpdateBody = {
  locale: string
  document: Record<string, unknown>
  expectedVersion: number
  actorId?: string
}
type SlugBody = { locale: string; slug: string; expectedVersion: number }
type TransitionBody = {
  locale: string
  status: 'draft' | 'review' | 'scheduled' | 'published' | 'archived'
  expectedVersion: number
  scheduledAt?: string
}
type HomeBody = { locale: string }

function sendDomainError(reply: FastifyReply, error: unknown): FastifyReply {
  if (error instanceof VersionConflictError) {
    return reply.code(409).send({ code: 'VERSION_CONFLICT', message: error.message })
  }
  if (error instanceof ContentNotFoundError) {
    return reply.code(404).send({ code: 'CONTENT_NOT_FOUND', message: error.message })
  }
  return reply.code(400).send({
    code: 'CONTENT_OPERATION_FAILED',
    message: error instanceof Error ? error.message : 'Content operation failed',
  })
}

export function registerContentRoutes(
  app: FastifyInstance,
  service: ContentOperations,
  auth: AuthService,
): void {
  const adminAuth = { preHandler: requireSession(auth) }

  app.post<{ Params: TypeParams; Body: CreateBody }>(
    '/api/admin/v1/content/:type',
    { ...adminAuth, schema: { params: contentParams, body: createBody } },
    async (request, reply) => {
      try {
        return reply.code(201).send(
          await service.create({
            ...request.body,
            type: request.params.type,
            ...(request.nodularUserId ? { actorId: request.nodularUserId } : {}),
          }),
        )
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.post<{ Params: ContentIdParams; Body: LocalizationBody }>(
    '/api/admin/v1/content/:type/:id/localizations',
    { ...adminAuth, schema: { params: contentIdParams, body: localizationBody } },
    async (request, reply) => {
      try {
        return reply.code(201).send(
          await service.addLocalization({
            ...request.body,
            entryId: request.params.id,
            ...(request.nodularUserId ? { actorId: request.nodularUserId } : {}),
          }),
        )
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.get<{ Params: TypeParams; Querystring: LocaleQuery }>(
    '/api/admin/v1/content/:type',
    { ...adminAuth, schema: { params: contentParams, querystring: localeQuery } },
    async (request, reply) => {
      try {
        return await service.list(request.params.type, request.query.locale)
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.get<{ Params: ContentIdParams; Querystring: LocaleQuery }>(
    '/api/admin/v1/content/:type/:id/localizations',
    { ...adminAuth, schema: { params: contentIdParams } },
    async (request, reply) => {
      try {
        return await service.listLocalizations(request.params.id)
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.get<{ Params: ContentIdParams; Querystring: LocaleQuery }>(
    '/api/admin/v1/content/:type/:id/revisions',
    { ...adminAuth, schema: { params: contentIdParams, querystring: localeQuery } },
    async (request, reply) => {
      try {
        return await service.listRevisions(request.params.id, request.query.locale)
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.get<{ Params: ContentIdParams; Querystring: LocaleQuery }>(
    '/api/admin/v1/content/:type/:id',
    { ...adminAuth, schema: { params: contentIdParams, querystring: localeQuery } },
    async (request, reply) => {
      try {
        return await service.get(request.params.id, request.query.locale)
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.patch<{ Params: ContentIdParams; Body: UpdateBody }>(
    '/api/admin/v1/content/:type/:id',
    { ...adminAuth, schema: { params: contentIdParams, body: updateBody } },
    async (request, reply) => {
      try {
        return await service.updateDraft({
          id: request.params.id,
          ...request.body,
          ...(request.nodularUserId ? { actorId: request.nodularUserId } : {}),
        })
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.post<{ Params: ContentIdParams; Body: UpdateBody }>(
    '/api/admin/v1/content/:type/:id/autosave',
    { ...adminAuth, schema: { params: contentIdParams, body: updateBody } },
    async (request, reply) => {
      try {
        return reply.code(200).send(
          await service.autosave({
            id: request.params.id,
            ...request.body,
            ...(request.nodularUserId ? { actorId: request.nodularUserId } : {}),
          }),
        )
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.patch<{ Params: ContentIdParams; Body: SlugBody }>(
    '/api/admin/v1/content/:type/:id/slug',
    { ...adminAuth, schema: { params: contentIdParams, body: slugBody } },
    async (request, reply) => {
      try {
        return await service.updateSlug(
          request.params.id,
          request.body.locale,
          request.body.slug,
          request.body.expectedVersion,
        )
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.post<{ Params: ContentIdParams; Body: TransitionBody }>(
    '/api/admin/v1/content/:type/:id/transition',
    { ...adminAuth, schema: { params: contentIdParams, body: transitionBody } },
    async (request, reply) => {
      try {
        return await service.transition(
          request.params.id,
          request.body.locale,
          request.body.status,
          request.body.expectedVersion,
          request.body.scheduledAt ? new Date(request.body.scheduledAt) : undefined,
        )
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.post<{ Params: ContentIdParams; Body: HomeBody }>(
    '/api/admin/v1/content/:type/:id/home',
    { ...adminAuth, schema: { params: contentIdParams, body: homeBody } },
    async (request, reply) => {
      try {
        return await service.setHome(request.params.id, request.body.locale)
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.post<{
    Params: ContentIdParams & { revisionId: string }
    Body: { locale: string; expectedVersion: number }
  }>(
    '/api/admin/v1/content/:type/:id/revisions/:revisionId/restore',
    {
      ...adminAuth,
      schema: {
        params: Type.Object({
          ...contentIdParams.properties,
          revisionId: Type.String({ minLength: 1 }),
        }),
        body: restoreRevisionBody,
      },
    },
    async (request, reply) => {
      try {
        return await service.restoreRevision({
          id: request.params.id,
          revisionId: request.params.revisionId,
          ...request.body,
          ...(request.nodularUserId ? { actorId: request.nodularUserId } : {}),
        })
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.delete<{ Params: ContentIdParams; Body: { locale: string; expectedVersion: number } }>(
    '/api/admin/v1/content/:type/:id',
    {
      ...adminAuth,
      schema: {
        params: contentIdParams,
        body: Type.Object({
          locale: Type.String({ minLength: 2 }),
          expectedVersion: Type.Integer({ minimum: 1 }),
        }),
      },
    },
    async (request, reply) => {
      try {
        return await service.softDelete(
          request.params.id,
          request.body.locale,
          request.body.expectedVersion,
        )
      } catch (error) {
        return sendDomainError(reply, error)
      }
    },
  )

  app.get<{ Params: PublicParams }>(
    '/api/public/v1/content/:type/:locale/:slug',
    { schema: { params: publicParams } },
    async (request, reply) => {
      try {
        return await service.getPublic(
          request.params.type,
          request.params.locale,
          request.params.slug,
        )
      } catch (error) {
        const redirect = await service.resolveRedirect(request.params.locale, request.params.slug)
        if (redirect) {
          return reply.redirect(
            redirect.statusCode,
            `/api/public/v1/content/${request.params.type}/${request.params.locale}/${redirect.to}`,
          )
        }
        return sendDomainError(reply, error)
      }
    },
  )
}
