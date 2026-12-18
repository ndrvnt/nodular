import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import cookie from '@fastify/cookie'
import Fastify from 'fastify'
import { expect, it } from 'vitest'
import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'
import { ContentTypeRegistry, InMemoryContentService } from '@nodular/content'
import { LiquidRenderer, PageRenderer, loadTheme } from '@nodular/renderer'

import { MenuWorkspace } from '../menu-workspace.js'
import { registerMenuRoutes } from './menus.js'

it('persists multiple menus, switches the active menu and renders only published page links', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nodular-menus-'))
  const file = pathToFileURL(join(directory, 'menus.json'))
  const workspace = new MenuWorkspace(file)
  const app = Fastify()
  try {
    await app.register(cookie)
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    const session = await auth.createSession('editor@example.test', 60)
    const headers = { cookie: `nodular_session=${session.id}` }
    const registry = new ContentTypeRegistry().register({
      name: 'page',
      version: 1,
      localized: true,
      public: true,
      fields: [{ name: 'title', type: 'text', required: true }],
    })
    const content = new InMemoryContentService(registry, { defaultLocale: 'it-IT' })
    const page = content.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'chi-siamo',
      document: { title: 'Chi siamo' },
    })
    const draft = content.create({
      type: 'page',
      locale: 'it-IT',
      slug: 'privata',
      document: { title: 'Bozza privata' },
    })
    content.transition(page.entry.id, 'it-IT', 'review', 1)
    content.transition(page.entry.id, 'it-IT', 'published', 1)
    const translated = content.addLocalization({
      entryId: page.entry.id,
      locale: 'en-US',
      slug: 'about',
      document: { title: 'About' },
    })
    content.transition(page.entry.id, 'en-US', 'review', translated.localization.version)
    content.transition(page.entry.id, 'en-US', 'published', translated.localization.version)
    registerMenuRoutes(app, auth, workspace, content)
    expect((await app.inject('/api/admin/v1/menus')).statusCode).toBe(401)
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/admin/v1/menus',
          payload: { expectedVersion: '0'.repeat(64), activeMenuId: null, menus: [] },
        })
      ).statusCode,
    ).toBe(401)
    const initial = (await app.inject({ url: '/api/admin/v1/menus', headers })).json()
    const first = randomUUID()
    const second = randomUUID()
    const menus = [
      {
        id: first,
        name: 'Principale',
        items: [
          { pageId: page.entry.id, locale: 'it-IT', label: '<Chi siamo>' },
          { pageId: draft.entry.id, locale: 'it-IT', label: '' },
        ],
      },
      {
        id: second,
        name: 'English',
        items: [{ pageId: page.entry.id, locale: 'en-US', label: '' }],
      },
    ]
    const save = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/menus',
      headers,
      payload: { expectedVersion: initial.version, activeMenuId: first, menus },
    })
    expect(save.statusCode).toBe(200)
    const restored = new MenuWorkspace(file)
    expect((await restored.read()).menus).toEqual(menus)
    const active = await restored.navigation(content, 'it-IT')
    expect(active).toEqual({
      name: 'Principale',
      items: [{ label: '<Chi siamo>', url: '/chi-siamo' }],
    })
    const theme = await loadTheme(
      new URL('../../../../themes/starter/nodular.theme.json', import.meta.url),
    )
    const html = await new PageRenderer(new LiquidRenderer(theme)).render({
      layout: 'layout:default',
      page: 'page:default',
      tree: [],
      context: {
        page: {
          url: '/chi-siamo',
          title: 'Chi siamo',
          locale: 'it-IT',
          body_html: '<p>Pagina</p>',
        },
        seo: { title: 'Chi siamo' },
        content_for_head: '',
        navigation: { main: '[[component:menu]]', active },
      },
    })
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('/api/public/v1/components/menu.js')
    expect(html).toContain('&lt;Chi siamo&gt;')
    expect(html).not.toContain('Bozza privata')
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/admin/v1/menus',
          headers,
          payload: { expectedVersion: initial.version, activeMenuId: first, menus },
        })
      ).statusCode,
    ).toBe(409)
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/admin/v1/menus',
          headers,
          payload: { expectedVersion: save.json().version, activeMenuId: randomUUID(), menus },
        })
      ).statusCode,
    ).toBe(400)
    const switchMenu = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/menus',
      headers,
      payload: { expectedVersion: save.json().version, activeMenuId: second, menus },
    })
    expect(switchMenu.statusCode).toBe(200)
    expect(await workspace.navigation(content, 'it-IT')).toEqual({
      name: 'English',
      items: [{ label: 'About', url: '/en-US/about' }],
    })
    content.updateSlug(page.entry.id, 'en-US', 'about-us', translated.localization.version)
    expect((await workspace.navigation(content, 'it-IT')).items[0]?.url).toBe('/en-US/about-us')
    const nestedMenus = [
      {
        id: first,
        name: 'Annidato',
        items: [
          {
            pageId: page.entry.id,
            locale: 'it-IT',
            label: 'Padre',
            children: [
              {
                pageId: page.entry.id,
                locale: 'en-US',
                label: 'Figlio',
                children: [
                  {
                    pageId: page.entry.id,
                    locale: 'it-IT',
                    label: '<Nipote>',
                  },
                ],
              },
              {
                pageId: draft.entry.id,
                locale: 'it-IT',
                label: 'Bozza nascosta',
                children: [
                  {
                    pageId: page.entry.id,
                    locale: 'it-IT',
                    label: 'Discendente nascosto',
                  },
                ],
              },
            ],
          },
        ],
      },
    ]
    const nestedSave = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/menus',
      headers,
      payload: {
        expectedVersion: switchMenu.json().version,
        activeMenuId: first,
        menus: nestedMenus,
      },
    })
    expect(nestedSave.statusCode).toBe(200)
    expect((await new MenuWorkspace(file).read()).menus).toEqual(nestedMenus)
    const nested = await workspace.navigation(content, 'it-IT')
    expect(nested.items[0]?.children).toEqual([
      {
        label: 'Figlio',
        url: '/en-US/about-us',
        children: [{ label: '<Nipote>', url: '/chi-siamo' }],
      },
    ])
    const nestedHtml = await new LiquidRenderer(theme).render('component:menu', {
      navigation: { active: nested },
      page: { url: '/en-US/about-us' },
    })
    expect(nestedHtml.match(/<ul\b/g)).toHaveLength(3)
    expect(nestedHtml).toContain('href="/en-US/about-us" aria-current="page"')
    expect(nestedHtml).toContain('&lt;Nipote&gt;')
    expect(nestedHtml).not.toContain('Discendente nascosto')
    expect(nestedHtml).not.toContain('Bozza nascosta')
    const invalidChild = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/menus',
      headers,
      payload: {
        expectedVersion: nestedSave.json().version,
        activeMenuId: first,
        menus: [
          {
            id: first,
            name: 'Non valido',
            items: [
              {
                pageId: page.entry.id,
                locale: 'it-IT',
                label: '',
                children: [{ pageId: randomUUID(), locale: 'it-IT', label: '' }],
              },
            ],
          },
        ],
      },
    })
    expect(invalidChild.statusCode).toBe(400)
    const tooManyItems = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/menus',
      headers,
      payload: {
        expectedVersion: nestedSave.json().version,
        activeMenuId: first,
        menus: [
          {
            id: first,
            name: 'Troppo grande',
            items: [
              {
                pageId: page.entry.id,
                locale: 'it-IT',
                label: '',
                children: Array.from({ length: 100 }, () => ({
                  pageId: page.entry.id,
                  locale: 'it-IT',
                  label: '',
                })),
              },
            ],
          },
        ],
      },
    })
    expect(tooManyItems.statusCode).toBe(400)
    expect((await workspace.read()).version).toBe(nestedSave.json().version)
    const clear = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/menus',
      headers,
      payload: { expectedVersion: nestedSave.json().version, activeMenuId: null, menus: [] },
    })
    expect(clear.statusCode).toBe(200)
    expect(await workspace.navigation(content, 'it-IT')).toEqual({ name: '', items: [] })
  } finally {
    await app.close()
    await rm(directory, { recursive: true, force: true })
  }
})
