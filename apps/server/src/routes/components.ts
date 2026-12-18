import type { FastifyInstance } from 'fastify'
import type { AuthService } from '@nodular/auth'
import type { TemplateRegistry } from '@nodular/renderer'
import { Type } from '@sinclair/typebox'

import { requireSession } from './auth.js'
import {
  ComponentConflictError,
  ComponentNotFoundError,
  ComponentValidationError,
  type ComponentWorkspace,
} from '../component-workspace.js'

const nameParams = Type.Object({ name: Type.String({ pattern: '^[a-z][a-z0-9-]*$' }) })
const componentBody = Type.Object({
  source: Type.String({ minLength: 1, maxLength: 262144 }),
  scriptSource: Type.String({ maxLength: 262144 }),
})

export function registerComponentRoutes(
  app: FastifyInstance,
  auth: AuthService,
  registry: TemplateRegistry | (() => TemplateRegistry),
  workspace: ComponentWorkspace | (() => ComponentWorkspace),
): void {
  const currentWorkspace = () => (typeof workspace === 'function' ? workspace() : workspace)
  const guard = { preHandler: requireSession(auth) }
  app.get('/api/admin/v1/components', guard, async () => currentWorkspace().list())
  app.get<{ Params: { name: string } }>(
    '/api/admin/v1/components/:name',
    { ...guard, schema: { params: nameParams } },
    async (request, reply) => {
      try {
        return currentWorkspace().get(request.params.name)
      } catch (error) {
        if (error instanceof ComponentNotFoundError) {
          return reply.code(404).send({ code: 'COMPONENT_NOT_FOUND' })
        }
        throw error
      }
    },
  )
  app.post<{ Body: { name: string; source: string; scriptSource: string } }>(
    '/api/admin/v1/components',
    {
      ...guard,
      schema: { body: Type.Intersect([nameParams, componentBody]) },
    },
    async (request, reply) => {
      try {
        return reply
          .code(201)
          .send(
            await currentWorkspace().create(
              request.body.name,
              request.body.source,
              request.body.scriptSource,
            ),
          )
      } catch (error) {
        if (error instanceof ComponentConflictError) {
          return reply.code(409).send({ code: 'COMPONENT_EXISTS' })
        }
        if (error instanceof ComponentValidationError) {
          return reply.code(400).send({ code: 'INVALID_COMPONENT', message: error.message })
        }
        throw error
      }
    },
  )
  app.put<{
    Params: { name: string }
    Body: { source: string; scriptSource: string; expectedVersion: string }
  }>(
    '/api/admin/v1/components/:name',
    {
      ...guard,
      schema: {
        params: nameParams,
        body: Type.Intersect([
          componentBody,
          Type.Object({ expectedVersion: Type.String({ pattern: '^[a-f0-9]{64}$' }) }),
        ]),
      },
    },
    async (request, reply) => {
      try {
        return await currentWorkspace().save(
          request.params.name,
          request.body.source,
          request.body.scriptSource,
          request.body.expectedVersion,
        )
      } catch (error) {
        if (error instanceof ComponentNotFoundError) {
          return reply.code(404).send({ code: 'COMPONENT_NOT_FOUND' })
        }
        if (error instanceof ComponentConflictError) {
          return reply.code(409).send({ code: 'VERSION_CONFLICT' })
        }
        if (error instanceof ComponentValidationError) {
          return reply.code(400).send({ code: 'INVALID_COMPONENT', message: error.message })
        }
        throw error
      }
    },
  )

  app.get<{ Params: { name: string } }>(
    '/api/public/v1/components/:name.js',
    async (request, reply) => {
      const currentRegistry = typeof registry === 'function' ? registry() : registry
      const name = request.params.name
      if (!/^[a-z][a-z0-9-]*$/.test(name)) return reply.code(404).send()
      const key = `component:${name}`
      if (!currentRegistry.has(key)) return reply.code(404).send()
      const template = currentRegistry.get(key)
      if (template.manifest.type !== 'component' || template.scriptSource === undefined) {
        return reply.code(404).send()
      }
      return reply
        .header('cache-control', 'no-cache')
        .type('text/javascript; charset=utf-8')
        .send(template.scriptSource)
    },
  )
}
