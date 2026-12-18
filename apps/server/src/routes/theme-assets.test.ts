import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'

import cookie from '@fastify/cookie'
import Fastify from 'fastify'
import { expect, it } from 'vitest'
import { AuthService, InMemoryInviteStore, InMemorySessionStore } from '@nodular/auth'

import { ThemeWorkspace } from '../theme-workspace.js'
import { registerThemeRoutes } from './themes.js'
import { registerComponentRoutes } from './components.js'

it('edits active theme CSS and component scripts with persistent overrides and version checks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nodular-theme-assets-'))
  const builtIn = join(root, 'themes')
  const data = join(root, 'data')
  const app = Fastify()
  try {
    await mkdir(builtIn)
    const source = new URL('../../../../themes/starter/', import.meta.url)
    await cp(source, join(builtIn, 'starter'), {
      recursive: true,
      filter: (path) => !basename(path).startsWith('._'),
    })
    await cp(source, join(builtIn, 'other'), {
      recursive: true,
      filter: (path) => !basename(path).startsWith('._'),
    })
    const manifestPath = join(builtIn, 'starter', 'nodular.theme.json')
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
    manifest.assets.push('assets/site.js')
    await writeFile(manifestPath, JSON.stringify(manifest))
    await writeFile(join(builtIn, 'starter', 'assets/site.js'), 'export const original = true')
    const themes = new ThemeWorkspace(pathToFileURL(builtIn), pathToFileURL(data))
    await themes.initialize()
    await app.register(cookie)
    const auth = new AuthService(new InMemorySessionStore(), new InMemoryInviteStore())
    const session = await auth.createSession('assets@example.test', 60)
    const headers = { cookie: `nodular_session=${session.id}` }
    registerThemeRoutes(app, auth, themes)
    registerComponentRoutes(
      app,
      auth,
      () => themes.active.registry,
      () => themes.active.components,
    )
    const url = '/api/admin/v1/themes/active/file'
    const fileUrl = (themeId: string, fileId: string) =>
      `${url}?${new URLSearchParams({ themeId, fileId })}`
    expect((await app.inject('/api/admin/v1/themes/active/files')).statusCode).toBe(401)
    expect((await app.inject(fileUrl('starter', 'asset:assets/theme.css'))).statusCode).toBe(401)
    const list = (await app.inject({ url: '/api/admin/v1/themes/active/files', headers })).json()
    expect(list.themeId).toBe('starter')
    expect(list.files).toContainEqual({
      id: 'asset:assets/theme.css',
      path: 'assets/theme.css',
      language: 'css',
    })
    expect(list.files).toContainEqual({
      id: 'component:menu',
      path: 'assets/menu.js',
      language: 'javascript',
      component: 'menu',
    })
    const css = (
      await app.inject({ url: fileUrl('starter', 'asset:assets/theme.css'), headers })
    ).json()
    const payload = {
      themeId: 'starter',
      fileId: css.id,
      source: 'body { color: rebeccapurple; }',
      expectedVersion: css.version,
    }
    expect((await app.inject({ method: 'PUT', url, payload })).statusCode).toBe(401)
    const savedCss = await app.inject({ method: 'PUT', url, headers, payload })
    expect(savedCss.statusCode).toBe(200)
    expect((await app.inject('/api/public/v1/themes/starter/assets/assets/theme.css')).body).toBe(
      payload.source,
    )
    expect(await readFile(join(builtIn, 'starter', 'assets/theme.css'), 'utf8')).toBe(css.source)
    expect((await app.inject({ method: 'PUT', url, headers, payload })).statusCode).toBe(409)
    expect(
      (await app.inject({ url: fileUrl('starter', 'asset:../theme.json'), headers })).statusCode,
    ).toBe(404)
    expect(
      (await app.inject({ url: fileUrl('starter', 'asset:nodular.theme.json'), headers }))
        .statusCode,
    ).toBe(404)
    const globalScript = await themes.readFile('starter', 'asset:assets/site.js')
    const globalSaved = await app.inject({
      method: 'PUT',
      url,
      headers,
      payload: {
        themeId: 'starter',
        fileId: globalScript.id,
        source: 'export const edited = true',
        expectedVersion: globalScript.version,
      },
    })
    expect(globalSaved.statusCode).toBe(200)
    expect((await app.inject('/api/public/v1/themes/starter/assets/assets/site.js')).body).toBe(
      'export const edited = true',
    )
    expect(themes.active.head).toContain('/api/public/v1/themes/starter/assets/assets/site.js')
    const original = themes.active.components.get('menu')
    const js = (await app.inject({ url: fileUrl('starter', 'component:menu'), headers })).json()
    const jsSource = 'document.body.dataset.menuEdited = "yes"'
    const savedJs = await app.inject({
      method: 'PUT',
      url,
      headers,
      payload: { themeId: 'starter', fileId: js.id, source: jsSource, expectedVersion: js.version },
    })
    expect(savedJs.statusCode).toBe(200)
    expect(themes.active.components.get('menu').source).toBe(original.source)
    expect((await app.inject('/api/public/v1/themes/starter/components/menu.js')).body).toBe(
      jsSource,
    )
    expect((await app.inject('/api/public/v1/themes/starter/assets/assets/menu.js')).body).toBe(
      jsSource,
    )
    expect(
      (
        await app.inject({
          method: 'PUT',
          url: '/api/admin/v1/components/menu',
          headers,
          payload: {
            source: original.source,
            scriptSource: original.scriptSource,
            expectedVersion: original.version,
          },
        })
      ).statusCode,
    ).toBe(409)
    const current = themes.active.components.get('menu')
    await themes.active.components.save(
      'menu',
      current.source,
      'console.log("modifica da Componenti")',
      current.version,
    )
    expect(
      (
        await app.inject({
          method: 'PUT',
          url,
          headers,
          payload: {
            themeId: 'starter',
            fileId: js.id,
            source: 'console.log("conflitto")',
            expectedVersion: savedJs.json().version,
          },
        })
      ).statusCode,
    ).toBe(409)
    expect(
      (await app.inject({ url: fileUrl('starter', 'component:menu'), headers })).json().source,
    ).toContain('modifica da Componenti')
    const restarted = new ThemeWorkspace(pathToFileURL(builtIn), pathToFileURL(data))
    await restarted.initialize()
    expect((await restarted.readFile('starter', css.id)).source).toBe(payload.source)
    expect((await restarted.readFile('starter', globalScript.id)).source).toBe(
      'export const edited = true',
    )
    expect((await restarted.readFile('starter', js.id)).source).toContain('modifica da Componenti')
    const oldSelection = await themes.snapshot()
    await themes.activate('other', oldSelection.version)
    expect(
      (
        await app.inject({
          method: 'PUT',
          url,
          headers,
          payload: { ...payload, expectedVersion: savedCss.json().version },
        })
      ).statusCode,
    ).toBe(409)
    const otherCss = (await app.inject({ url: fileUrl('other', css.id), headers })).json()
    expect(otherCss.source).toBe(css.source)
    expect(otherCss.version).not.toBe(css.version)
    expect((await app.inject('/api/public/v1/themes/starter/assets/assets/theme.css')).body).toBe(
      payload.source,
    )
    expect((await app.inject('/api/public/v1/themes/other/assets/assets/theme.css')).body).toBe(
      css.source,
    )
    const empty = await app.inject({
      method: 'PUT',
      url,
      headers,
      payload: { themeId: 'other', fileId: css.id, source: '', expectedVersion: otherCss.version },
    })
    expect(empty.statusCode).toBe(200)
    expect((await app.inject('/api/public/v1/themes/other/assets/assets/theme.css')).body).toBe('')
    const otherScript = await themes.readFile('other', 'component:menu')
    const clearedScript = await app.inject({
      method: 'PUT',
      url,
      headers,
      payload: {
        themeId: 'other',
        fileId: otherScript.id,
        source: '',
        expectedVersion: otherScript.version,
      },
    })
    expect(clearedScript.statusCode).toBe(200)
    expect(themes.active.components.get('menu').scriptSource).toBe('')
    expect((await app.inject('/api/public/v1/themes/other/assets/assets/menu.js')).body).toBe('')
    await themes.activate('starter', (await themes.snapshot()).version)
    expect((await themes.readFile('starter', css.id)).source).toBe(payload.source)
  } finally {
    await app.close()
    await rm(root, { recursive: true, force: true })
  }
})
