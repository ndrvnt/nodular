import { ThemeWorkspace, type ThemeRuntime } from './theme-workspace.js'
import { registerThemeRoutes } from './routes/themes.js'
import { MenuWorkspace } from './menu-workspace.js'
import { registerMenuRoutes } from './routes/menus.js'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'

import {
  ContentTypeRegistry,
  InMemoryContentService,
  PersistentContentService,
  type ContentSnapshot,
} from '@nodular/content'
import {
  PostgresContentStore,
  PostgresUserIdentityResolver,
  createPostgresConnection,
} from '@nodular/storage-postgres'
import { renderRichText } from '@nodular/renderer'
import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'
import { connectRedisSessionStore } from '@nodular/auth-redis'

import { registerAuthRoutes } from './routes/auth.js'
import { registerContentRoutes } from './routes/content.js'
import { registerContentTypeRoutes } from './routes/content-types.js'
import { registerComponentRoutes } from './routes/components.js'
import { registerPreviewRoutes } from './routes/preview.js'
import { registerHomeRoute } from './routes/home.js'
import { registerPublicContentRoutes } from './routes/public-content.js'
import { createSiteContext, registerSiteRoutes } from './routes/site.js'
import { registerTemplateRoutes } from './routes/templates.js'

const app = Fastify({ logger: { redact: ['req.url'] } })
await app.register(cookie)

const postgresConnection =
  process.env.CONTENT_STORAGE === 'postgres'
    ? createPostgresConnection(
        process.env.DATABASE_URL ?? 'postgres://nodular:nodular@localhost:5432/nodular',
      )
    : undefined
const userIdentityResolver = postgresConnection
  ? new PostgresUserIdentityResolver(postgresConnection.db)
  : undefined

const redisAuth =
  process.env.AUTH_STORAGE === 'redis'
    ? await connectRedisSessionStore(process.env.REDIS_URL ?? 'redis://localhost:6379')
    : undefined
const authService = new AuthService(
  redisAuth?.store ?? new InMemorySessionStore(),
  new InMemoryInviteStore(),
  userIdentityResolver,
)
if (redisAuth) app.addHook('onClose', async () => redisAuth.close())
registerAuthRoutes(app, authService)

const contentRegistry = new ContentTypeRegistry().register({
  name: 'page',
  version: 1,
  localized: true,
  public: true,
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'body', type: 'richText' },
    { name: 'template', type: 'select', options: ['page:default', 'page:about', 'page:contact'] },
  ],
})

const contentOptions = {
  defaultLocale: 'it-IT',
  fallbackLocales: ['en-US'],
} as const
const siteContext = createSiteContext({
  ...contentOptions,
  timezone: process.env.SITE_TIMEZONE ?? 'Europe/Rome',
})

const contentService = postgresConnection
  ? new PersistentContentService(
      contentRegistry,
      new PostgresContentStore(postgresConnection.db),
      contentOptions,
    )
  : new InMemoryContentService(contentRegistry, contentOptions)

const themes = new ThemeWorkspace(
  new URL('../../../themes/', import.meta.url),
  new URL('../../../.nodular/', import.meta.url),
)
await themes.initialize()

const menuWorkspace = new MenuWorkspace(new URL('../../../.nodular/menus.json', import.meta.url))

async function renderPublicPage(page: ContentSnapshot): Promise<string> {
  return renderWithTheme(themes.active, page)
}

async function renderWithTheme(theme: ThemeRuntime, page: ContentSnapshot): Promise<string> {
  const { registry: themeRegistry, renderer: pageRenderer } = theme
  const activeMenu = await menuWorkspace.navigation(contentService, contentOptions.defaultLocale)
  const pageUrl =
    page.localization.locale === contentOptions.defaultLocale
      ? `/${encodeURIComponent(page.localization.slug)}`
      : `/${encodeURIComponent(page.localization.locale)}/${encodeURIComponent(page.localization.slug)}`
  const document = page.revision.document
  const tree = Array.isArray(document.blocks) ? document.blocks : []
  const documentSeo =
    document.seo && typeof document.seo === 'object'
      ? (document.seo as Record<string, unknown>)
      : {}
  const documentTitle = typeof document.title === 'string' ? document.title : ''
  const seoTitle = typeof documentSeo.title === 'string' ? documentSeo.title : documentTitle
  const requestedTemplate = document.template
  const template =
    typeof requestedTemplate === 'string' &&
    themeRegistry.has(requestedTemplate) &&
    themeRegistry.get(requestedTemplate).manifest.type === 'page'
      ? requestedTemplate
      : 'page:default'
  return pageRenderer.render({
    layout: 'layout:default',
    page: template,
    tree: tree as Array<{ component: string; props?: Record<string, unknown> }>,
    context: {
      page: {
        ...document,
        url: pageUrl,
        body_html: renderRichText(document.body),
        locale: page.localization.locale,
        slug: page.localization.slug,
      },
      seo: { ...documentSeo, title: seoTitle },
      content_for_head: theme.head,
      navigation: {
        main: activeMenu.name && themeRegistry.has('component:menu') ? '[[component:menu]]' : '',
        active: activeMenu,
      },
    },
  })
}

if (postgresConnection) {
  app.addHook('onClose', async () => postgresConnection.close())
}

registerContentRoutes(app, contentService, authService)
registerMenuRoutes(app, authService, menuWorkspace, contentService)
registerPreviewRoutes(app, contentService, authService, renderPublicPage)
registerContentTypeRoutes(app, contentRegistry, authService, () =>
  themes.active.templates.list().map((template) => template.name),
)
registerComponentRoutes(
  app,
  authService,
  () => themes.active.registry,
  () => themes.active.components,
)
registerSiteRoutes(app, authService, siteContext)
registerTemplateRoutes(app, authService, () => themes.active.templates)
registerThemeRoutes(app, authService, themes, async (theme) => {
  for (const page of await contentService.list('page')) {
    if (page.localization.status === 'published') await renderWithTheme(theme, page)
  }
})
registerHomeRoute(app, contentService, contentOptions.defaultLocale, renderPublicPage)
registerPublicContentRoutes(app, contentService, contentOptions.defaultLocale, renderPublicPage)

app.get('/health/live', async () => ({ status: 'ok' }))

app.get('/health/ready', async () => ({ status: 'ok' }))

const port = Number(process.env.PORT ?? 3000)

if (process.env.NODE_ENV !== 'test') {
  await app.listen({ host: '0.0.0.0', port })
}

export { app }
