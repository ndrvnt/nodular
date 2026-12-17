import type { FastifyInstance } from 'fastify'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { Type } from '@sinclair/typebox'

import type { AuthService } from '@nodular/auth'

const inviteBody = Type.Object({
  email: Type.String({ format: 'email' }),
  ttlSeconds: Type.Optional(Type.Integer({ minimum: 60, maximum: 604800 })),
})
const loginBody = Type.Object({
  token: Type.String({ minLength: 16, maxLength: 512 }),
})

type InviteBody = { email: string; ttlSeconds?: number }
type LoginBody = { token: string }

export const sessionCookie = 'nodular_session'

declare module 'fastify' {
  interface FastifyRequest {
    nodularUserId?: string
  }
}

export function requireSession(auth: AuthService) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const sessionId = request.cookies[sessionCookie]
    if (!sessionId) {
      reply.code(401).send({ code: 'UNAUTHENTICATED' })
      return
    }

    const session = await auth.getSession(sessionId)
    if (!session) {
      reply.code(401).send({ code: 'UNAUTHENTICATED' })
      return
    }

    request.nodularUserId = await auth.resolveUserId(session.userId)
  }
}

function setSessionCookie(reply: FastifyReply, expiresAt: Date, sessionId: string): void {
  reply.setCookie(sessionCookie, sessionId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  })
}

export function registerAuthRoutes(app: FastifyInstance, auth: AuthService): void {
  const sessionGuard = requireSession(auth)

  app.post<{ Body: InviteBody }>(
    '/api/admin/v1/auth/invites',
    {
      // La creazione pubblica dell'invito serve solo al bootstrap locale.
      // In produzione è consentita soltanto a una sessione già autenticata.
      preHandler: async (request, reply) => {
        if (process.env.NODE_ENV === 'production') await sessionGuard(request, reply)
      },
      schema: { body: inviteBody },
    },
    async (request, reply) => {
      const result = await auth.createInvite(request.body.email, request.body.ttlSeconds ?? 86400)
      const response = {
        inviteId: result.invite.id,
        email: result.invite.email,
        expiresAt: result.invite.expiresAt,
        ...(process.env.NODE_ENV !== 'production' ? { token: result.token } : {}),
      }
      return reply.code(201).send(response)
    },
  )

  app.post<{ Body: LoginBody }>(
    '/api/admin/v1/auth/login',
    { schema: { body: loginBody } },
    async (request, reply) => {
      const invite = await auth.consumeInvite(request.body.token)
      if (!invite) {
        return reply.code(401).send({ code: 'INVALID_INVITE_TOKEN' })
      }

      const session = await auth.createSession(invite.email, 28800)
      setSessionCookie(reply, session.expiresAt, session.id)
      reply.header('cache-control', 'no-store')
      return { userId: session.userId, expiresAt: session.expiresAt }
    },
  )

  app.get('/api/admin/v1/auth/session', async (request, reply) => {
    const sessionId = request.cookies[sessionCookie]
    if (!sessionId) return reply.code(401).send({ code: 'UNAUTHENTICATED' })
    const session = await auth.getSession(sessionId)
    if (!session) return reply.code(401).send({ code: 'UNAUTHENTICATED' })
    reply.header('cache-control', 'no-store')
    return { userId: session.userId, expiresAt: session.expiresAt }
  })

  app.delete('/api/admin/v1/auth/session', async (request, reply) => {
    const sessionId = request.cookies[sessionCookie]
    if (sessionId) await auth.deleteSession(sessionId)
    reply.clearCookie(sessionCookie, { path: '/' })
    return reply.code(204).send()
  })
}
