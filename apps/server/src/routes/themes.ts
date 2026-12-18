import type { FastifyInstance } from 'fastify'
import { Type } from '@sinclair/typebox'
import type { AuthService } from '@nodular/auth'

import {
  ThemeConflictError,
  ThemeValidationError,
  type ThemeRuntime,
  type ThemeWorkspace,
} from '../theme-workspace.js'
import { requireSession } from './auth.js'

export function registerThemeRoutes(
  app: FastifyInstance,
  auth: AuthService,
  themes: ThemeWorkspace,
  validate?: (theme: ThemeRuntime) => Promise<void>,
): void {
  const guard = { preHandler: requireSession(auth) }
  app.addContentTypeParser(
    ['application/zip', 'application/octet-stream'],
    { parseAs: 'buffer', bodyLimit: 10 * 1024 * 1024 },
    (_request, body, done) => done(null, body),
  )
  app.get('/api/admin/v1/themes', guard, async (_request, reply) => {
    reply.header('cache-control', 'no-store')
    return themes.snapshot()
  })
  app.get('/api/admin/v1/themes/active/files', guard, async (_request, reply) => {
    reply.header('cache-control', 'no-store')
    return themes.listFiles()
  })
  app.get<{ Querystring: { themeId: string; fileId: string } }>(
    '/api/admin/v1/themes/active/file',
    {
      ...guard,
      schema: {
        querystring: Type.Object({
          themeId: Type.String({ minLength: 1, maxLength: 64 }),
          fileId: Type.String({ minLength: 1, maxLength: 1024 }),
        }),
      },
    },
    async (request, reply) => {
      reply.header('cache-control', 'no-store')
      try {
        return await themes.readFile(request.query.themeId, request.query.fileId)
      } catch (error) {
        if (error instanceof ThemeConflictError)
          return reply.code(409).send({ code: 'VERSION_CONFLICT', message: error.message })
        if (error instanceof ThemeValidationError)
          return reply.code(404).send({ code: 'THEME_FILE_NOT_FOUND', message: error.message })
        throw error
      }
    },
  )
  app.put<{ Body: { themeId: string; fileId: string; source: string; expectedVersion: string } }>(
    '/api/admin/v1/themes/active/file',
    {
      ...guard,
      bodyLimit: 4 * 1024 * 1024,
      schema: {
        body: Type.Object(
          {
            themeId: Type.String({ minLength: 1, maxLength: 64 }),
            fileId: Type.String({ minLength: 1, maxLength: 1024 }),
            source: Type.String({ maxLength: 1048576 }),
            expectedVersion: Type.String({ minLength: 64, maxLength: 64 }),
          },
          { additionalProperties: false },
        ),
      },
    },
    async (request, reply) => {
      reply.header('cache-control', 'no-store')
      try {
        return await themes.saveFile(
          request.body.themeId,
          request.body.fileId,
          request.body.source,
          request.body.expectedVersion,
        )
      } catch (error) {
        if (error instanceof ThemeConflictError)
          return reply.code(409).send({ code: 'VERSION_CONFLICT', message: error.message })
        if (error instanceof ThemeValidationError)
          return reply.code(404).send({ code: 'THEME_FILE_NOT_FOUND', message: error.message })
        throw error
      }
    },
  )
  app.get('/api/admin/v1/themes/base.zip', guard, async (_request, reply) =>
    reply
      .header('cache-control', 'no-store')
      .header('content-disposition', 'attachment; filename="nodular-base-theme.zip"')
      .type('application/zip')
      .send(await themes.baseArchive()),
  )
  app.post<{ Body: Buffer }>(
    '/api/admin/v1/themes',
    { ...guard, bodyLimit: 10 * 1024 * 1024 },
    async (request, reply) => {
      if (!Buffer.isBuffer(request.body))
        return reply.code(400).send({ code: 'INVALID_THEME', message: 'Carica un archivio ZIP' })
      try {
        return reply.code(201).send(await themes.install(request.body))
      } catch (error) {
        if (error instanceof ThemeConflictError)
          return reply.code(409).send({ code: 'THEME_CONFLICT', message: error.message })
        if (error instanceof ThemeValidationError)
          return reply.code(400).send({ code: 'INVALID_THEME', message: error.message })
        throw error
      }
    },
  )
  app.post<{ Params: { id: string }; Body: { expectedVersion: string } }>(
    '/api/admin/v1/themes/:id/activate',
    {
      ...guard,
      schema: {
        params: Type.Object({ id: Type.String({ pattern: '^[a-z][a-z0-9-]{0,63}$' }) }),
        body: Type.Object({ expectedVersion: Type.String({ minLength: 1, maxLength: 128 }) }),
      },
    },
    async (request, reply) => {
      try {
        return await themes.activate(request.params.id, request.body.expectedVersion, validate)
      } catch (error) {
        if (error instanceof ThemeConflictError)
          return reply.code(409).send({ code: 'VERSION_CONFLICT', message: error.message })
        request.log.warn({ err: error }, 'Theme activation failed')
        return reply.code(400).send({
          code: 'INVALID_THEME',
          message: error instanceof Error ? error.message : 'Tema non valido',
        })
      }
    },
  )
  app.get<{ Params: { id: string; name: string } }>(
    '/api/public/v1/themes/:id/components/:name.js',
    async (request, reply) => {
      try {
        const script = await themes.componentScript(request.params.id, request.params.name)
        return reply
          .header('x-content-type-options', 'nosniff')
          .header('cache-control', 'no-cache')
          .type('text/javascript; charset=utf-8')
          .send(script)
      } catch {
        return reply.code(404).send({ code: 'THEME_SCRIPT_NOT_FOUND' })
      }
    },
  )
  app.get<{ Params: { id: string; '*': string } }>(
    '/api/public/v1/themes/:id/assets/*',
    async (request, reply) => {
      try {
        const asset = await themes.asset(request.params.id, request.params['*'])
        return reply
          .header('x-content-type-options', 'nosniff')
          .header('cache-control', 'no-cache')
          .type(asset.type)
          .send(asset.bytes)
      } catch {
        return reply.code(404).send({ code: 'THEME_ASSET_NOT_FOUND' })
      }
    },
  )
}
