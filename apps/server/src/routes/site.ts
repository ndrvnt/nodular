import { Type } from '@sinclair/typebox'
import type { FastifyInstance } from 'fastify'

import type { AuthService } from '@nodular/auth'

import { requireSession } from './auth.js'

export interface SiteContext {
  readonly defaultLocale: string
  readonly fallbackLocales: readonly string[]
  readonly timezone: string
}

const siteContextResponse = Type.Object({
  defaultLocale: Type.String({ minLength: 2 }),
  fallbackLocales: Type.Array(Type.String({ minLength: 2 })),
  timezone: Type.String({ minLength: 1 }),
})

export function normalizeSiteTimezone(timezone: string): string {
  if (!timezone.trim()) throw new Error('SITE_TIMEZONE must not be empty')

  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: timezone }).resolvedOptions().timeZone
  } catch {
    throw new Error(`Invalid site timezone: ${timezone}`)
  }
}

export function createSiteContext(options: {
  readonly defaultLocale: string
  readonly fallbackLocales?: readonly string[]
  readonly timezone: string
}): SiteContext {
  return {
    defaultLocale: options.defaultLocale,
    fallbackLocales: [...(options.fallbackLocales ?? [])],
    timezone: normalizeSiteTimezone(options.timezone),
  }
}

export function registerSiteRoutes(
  app: FastifyInstance,
  auth: AuthService,
  context: SiteContext,
): void {
  app.get(
    '/api/admin/v1/site/context',
    {
      preHandler: requireSession(auth),
      schema: { response: { 200: siteContextResponse } },
    },
    async () => context,
  )
}
