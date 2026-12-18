import { Type } from '@sinclair/typebox'
import type { FastifyInstance } from 'fastify'

import type { AuthService } from '@nodular/auth'

import { requireSession } from './auth.js'
import { TemplateVersionConflictError, type TemplateWorkspace } from '../template-workspace.js'

const updateBody = Type.Object({
  source: Type.String({ minLength: 1, maxLength: 262144 }),
  expectedVersion: Type.String({ minLength: 64, maxLength: 64 }),
})

export function registerTemplateRoutes(
  app: FastifyInstance,
  auth: AuthService,
  workspace: TemplateWorkspace | (() => TemplateWorkspace),
): void {
  const currentWorkspace = () => (typeof workspace === 'function' ? workspace() : workspace)
  const guard = { preHandler: requireSession(auth) }
  app.get('/api/admin/v1/templates', guard, async () => currentWorkspace().list())
  app.put<{ Params: { name: string }; Body: { source: string; expectedVersion: string } }>(
    '/api/admin/v1/templates/:name',
    { ...guard, schema: { params: Type.Object({ name: Type.String() }), body: updateBody } },
    async (request, reply) => {
      try {
        return await currentWorkspace().save(
          request.params.name,
          request.body.source,
          request.body.expectedVersion,
        )
      } catch (error) {
        if (error instanceof TemplateVersionConflictError) {
          return reply.code(409).send({
            code: 'VERSION_CONFLICT',
            message: 'Template changed; reload it before saving',
          })
        }
        return reply.code(400).send({
          code: 'INVALID_TEMPLATE',
          message: error instanceof Error ? error.message : 'Invalid template',
        })
      }
    },
  )
}
