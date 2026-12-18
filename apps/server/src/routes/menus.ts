import type { FastifyInstance } from 'fastify'
import { Type } from '@sinclair/typebox'
import type { AuthService } from '@nodular/auth'
import { ContentNotFoundError, type ContentOperations } from '@nodular/content'

import {
  MenuConflictError,
  type MenuWorkspace,
  type MenuConfiguration,
  type MenuItem,
} from '../menu-workspace.js'
import { requireSession } from './auth.js'

const itemSchema = Type.Recursive((Self) =>
  Type.Object(
    {
      pageId: Type.String({ format: 'uuid' }),
      locale: Type.String({ minLength: 2, maxLength: 16 }),
      label: Type.String({ maxLength: 200 }),
      children: Type.Optional(Type.Array(Self, { maxItems: 100 })),
    },
    { additionalProperties: false },
  ),
)
const schema = Type.Object(
  {
    expectedVersion: Type.String({ minLength: 64, maxLength: 64 }),
    activeMenuId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
    menus: Type.Array(
      Type.Object(
        {
          id: Type.String({ format: 'uuid' }),
          name: Type.String({ minLength: 1, maxLength: 100, pattern: '\\S' }),
          items: Type.Array(itemSchema, { maxItems: 100 }),
        },
        { additionalProperties: false },
      ),
      { maxItems: 30 },
    ),
  },
  { additionalProperties: false },
)

export function registerMenuRoutes(
  app: FastifyInstance,
  auth: AuthService,
  workspace: MenuWorkspace,
  content: ContentOperations,
): void {
  const guard = { preHandler: requireSession(auth) }
  app.get('/api/admin/v1/menus', guard, async (_request, reply) => {
    reply.header('cache-control', 'no-store')
    return workspace.read()
  })
  app.put<{ Body: MenuConfiguration & { expectedVersion: string } }>(
    '/api/admin/v1/menus',
    { ...guard, schema: { body: schema } },
    async (request, reply) => {
      try {
        for (const menu of request.body.menus) {
          const pending: MenuItem[] = [...menu.items]
          let count = 0
          while (pending.length) {
            const item = pending.pop()!
            count += 1
            if (count > 100)
              return reply.code(400).send({
                code: 'INVALID_MENU',
                message: 'Ogni menu può contenere al massimo 100 voci, inclusi i sottomenu',
              })
            pending.push(...(item.children ?? []))
            const page = await content.get(item.pageId, item.locale)
            if (page.entry.type !== 'page' || page.localization.locale !== item.locale)
              return reply
                .code(400)
                .send({ code: 'INVALID_MENU_PAGE', message: 'Pagina o lingua non disponibile' })
          }
        }
        return await workspace.save(
          { activeMenuId: request.body.activeMenuId, menus: request.body.menus },
          request.body.expectedVersion,
        )
      } catch (error) {
        if (error instanceof MenuConflictError)
          return reply.code(409).send({ code: 'VERSION_CONFLICT', message: error.message })
        if (error instanceof ContentNotFoundError)
          return reply
            .code(400)
            .send({ code: 'INVALID_MENU_PAGE', message: 'Pagina non disponibile' })
        if (error instanceof Error && error.message.startsWith('Il menu attivo'))
          return reply.code(400).send({ code: 'INVALID_MENU', message: error.message })
        throw error
      }
    },
  )
}
