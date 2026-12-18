import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import cookie from '@fastify/cookie'
import Fastify from 'fastify'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { expect, it } from 'vitest'
import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'

import { ThemeWorkspace } from '../theme-workspace.js'
import { registerThemeRoutes } from './themes.js'
import { registerTemplateRoutes } from './templates.js'
import { registerComponentRoutes } from './components.js'

it('imports ZIP themes, switches atomically, persists selection and isolates editor overrides', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nodular-themes-'))
  const builtIn = join(root, 'themes')
  const data = join(root, 'data')
  const app = Fastify()
  try {
    await mkdir(builtIn)
    await cp(new URL('../../../../themes/starter/', import.meta.url), join(builtIn, 'starter'), {
      recursive: true,
      filter: (source) => !basename(source).startsWith('._'),
    })
    await mkdir(join(data, 'templates'), { recursive: true })
    await writeFile(
      join(data, 'templates', 'page_default.liquid'),
      '<p>Personalizzazione esistente</p>',
    )
    const themes = new ThemeWorkspace(pathToFileURL(builtIn), pathToFileURL(data))
    await themes.initialize()
    expect(
      themes.active.templates.list().find((template) => template.name === 'page:default')?.source,
    ).toContain('Personalizzazione esistente')
    await app.register(cookie)
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    const session = await auth.createSession('themes@example.test', 60)
    const headers = { cookie: `nodular_session=${session.id}` }
    let rejectActivation = false
    let rendered = ''
    registerThemeRoutes(app, auth, themes, async (theme) => {
      if (rejectActivation) throw new Error('Componente richiesto dalla pagina non disponibile')
      rendered = await theme.renderer.render({
        layout: 'layout:default',
        page: 'page:default',
        tree: [],
        context: {
          page: { title: 'Pagina', url: '/pagina', locale: 'it-IT', body_html: '<p>Contenuto</p>' },
          seo: { title: 'Pagina' },
          content_for_head: theme.head,
          navigation: {
            main: '[[component:menu]]',
            active: { name: 'Main', items: [{ label: 'Pagina', url: '/pagina' }] },
          },
        },
      })
    })
    registerTemplateRoutes(app, auth, () => themes.active.templates)
    registerComponentRoutes(
      app,
      auth,
      () => themes.active.registry,
      () => themes.active.components,
    )
    expect((await app.inject('/api/admin/v1/themes')).statusCode).toBe(401)
    expect((await app.inject('/api/admin/v1/themes/base.zip')).statusCode).toBe(401)
    const initial = (await app.inject({ url: '/api/admin/v1/themes', headers })).json()
    expect(initial.activeThemeId).toBe('starter')
    const download = await app.inject({ url: '/api/admin/v1/themes/base.zip', headers })
    expect(download.statusCode).toBe(200)
    expect(download.headers['content-type']).toContain('application/zip')
    const files = unzipSync(download.rawPayload)
    const manifest = JSON.parse(Buffer.from(files['nodular.theme.json']!).toString())
    expect(manifest.name).toBe('my-theme')
    expect(files['assets/menu.js']).toBeDefined()
    expect(files['partials/menu-items.liquid']).toBeDefined()
    manifest.name = 'ocean'
    files['nodular.theme.json'] = strToU8(JSON.stringify(manifest))
    files['assets/menu.js'] = strToU8("document.body.dataset.ocean = 'yes'")
    files['assets/theme.css'] = strToU8('body { background: navy; }')
    const archive = Buffer.from(zipSync(files))
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/admin/v1/themes',
          headers: { 'content-type': 'application/zip' },
          payload: archive,
        })
      ).statusCode,
    ).toBe(401)
    const uploaded = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/themes',
      headers: { ...headers, 'content-type': 'application/zip' },
      payload: archive,
    })
    expect(uploaded.statusCode).toBe(201)
    expect(uploaded.json().activeThemeId).toBe('starter')
    expect(uploaded.json().themes).toHaveLength(2)
    const starterTemplate = themes.active.templates
      .list()
      .find((template) => template.name === 'page:default')!
    const originalComponentVersion = themes.active.components.get('hero').version
    const activation = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/themes/ocean/activate',
      headers,
      payload: { expectedVersion: initial.version },
    })
    expect(activation.statusCode).toBe(200)
    expect(rendered).toContain('/api/public/v1/themes/ocean/components/menu.js')
    expect(
      activation.json().themes.filter((theme: { active: boolean }) => theme.active),
    ).toHaveLength(1)
    expect(themes.active.head).toContain('/api/public/v1/themes/ocean/assets/assets/theme.css')
    const oceanTemplate = themes.active.templates
      .list()
      .find((template) => template.name === 'page:default')!
    expect(oceanTemplate.source).not.toContain('Personalizzazione esistente')
    const stale = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/templates/page:default',
      headers,
      payload: { source: '<p>Vecchio editor</p>', expectedVersion: starterTemplate.version },
    })
    expect(stale.statusCode).toBe(409)
    expect(themes.active.components.get('hero').version).not.toBe(originalComponentVersion)
    const css = await app.inject('/api/public/v1/themes/ocean/assets/assets/theme.css')
    expect(css.statusCode).toBe(200)
    expect(css.headers['content-type']).toContain('text/css')
    expect(css.body).toContain('navy')
    const oceanScript = await app.inject('/api/public/v1/themes/ocean/components/menu.js')
    expect(oceanScript.statusCode).toBe(200)
    expect(oceanScript.body).toContain('dataset.ocean')
    expect(
      (await app.inject('/api/public/v1/themes/ocean/assets/nodular.theme.json')).statusCode,
    ).toBe(404)
    expect(
      (await app.inject('/api/public/v1/themes/ocean/assets/%2e%2e/theme.json')).statusCode,
    ).toBe(404)
    const edited = await app.inject({
      method: 'PUT',
      url: '/api/admin/v1/templates/page:default',
      headers,
      payload: { source: '<p>Ocean personalizzato</p>', expectedVersion: oceanTemplate.version },
    })
    expect(edited.statusCode).toBe(200)
    const restarted = new ThemeWorkspace(pathToFileURL(builtIn), pathToFileURL(data))
    await restarted.initialize()
    expect(restarted.active.id).toBe('ocean')
    expect(
      restarted.active.templates.list().find((template) => template.name === 'page:default')
        ?.source,
    ).toContain('Ocean personalizzato')
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/admin/v1/themes/starter/activate',
          headers,
          payload: { expectedVersion: initial.version },
        })
      ).statusCode,
    ).toBe(409)
    rejectActivation = true
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/admin/v1/themes/starter/activate',
          headers,
          payload: { expectedVersion: activation.json().version },
        })
      ).statusCode,
    ).toBe(400)
    expect(themes.active.id).toBe('ocean')
    expect(JSON.parse(await readFile(join(data, 'theme.json'), 'utf8')).id).toBe('ocean')
    rejectActivation = false
    const restored = await app.inject({
      method: 'POST',
      url: '/api/admin/v1/themes/starter/activate',
      headers,
      payload: { expectedVersion: activation.json().version },
    })
    expect(restored.statusCode).toBe(200)
    expect(
      themes.active.templates.list().find((template) => template.name === 'page:default')?.source,
    ).toContain('Personalizzazione esistente')
    expect(themes.active.components.get('hero').version).toBe(originalComponentVersion)
    expect((await app.inject('/api/public/v1/themes/ocean/components/menu.js')).body).toContain(
      'dataset.ocean',
    )
    expect(
      (await app.inject('/api/public/v1/themes/starter/components/menu.js')).body,
    ).not.toContain('dataset.ocean')
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/admin/v1/themes',
          headers: { ...headers, 'content-type': 'application/zip' },
          payload: archive,
        })
      ).statusCode,
    ).toBe(409)
    const malicious = Buffer.from(zipSync({ '../escaped.txt': strToU8('unsafe') }))
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/admin/v1/themes',
          headers: { ...headers, 'content-type': 'application/zip' },
          payload: malicious,
        })
      ).statusCode,
    ).toBe(400)
    expect(await readdir(root)).not.toContain('escaped.txt')
    manifest.name = 'broken'
    files['nodular.theme.json'] = strToU8(JSON.stringify(manifest))
    files['templates/page.liquid'] = strToU8('{% if %}')
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/admin/v1/themes',
          headers: { ...headers, 'content-type': 'application/zip' },
          payload: Buffer.from(zipSync(files)),
        })
      ).statusCode,
    ).toBe(400)
    expect((await readdir(join(data, 'themes'))).sort()).toEqual(['ocean'])
    expect(themes.active.id).toBe('starter')
  } finally {
    await app.close()
    await rm(root, { recursive: true, force: true })
  }
})
