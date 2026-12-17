import { describe, expect, it } from 'vitest'

import { LiquidRenderer } from './liquid-renderer.js'
import { PageRenderer } from './page-renderer.js'
import { PreviewTokenService } from './preview.js'
import { TemplateRegistry } from './registry.js'

describe('renderer', () => {
  it('renderizza template Liquid senza accesso al filesystem', async () => {
    const registry = new TemplateRegistry().register({
      manifest: { name: 'page', type: 'page', file: 'page.liquid' },
      source: '<h1>{{ page.title }}</h1>',
    })
    const renderer = new LiquidRenderer(registry)

    await expect(renderer.render('page', { page: { title: 'Nodular' } })).resolves.toBe(
      '<h1>Nodular</h1>',
    )
  })

  it('compone componenti e layout', async () => {
    const registry = new TemplateRegistry()
      .register({
        manifest: { name: 'layout', type: 'layout', file: 'layout.liquid' },
        source: '<html><body>{{ content | raw }}</body></html>',
      })
      .register({
        manifest: { name: 'page', type: 'page', file: 'page.liquid' },
        source: '{{ components | raw }}',
      })
      .register({
        manifest: { name: 'component:hero', type: 'component', file: 'hero.liquid' },
        source: '<h1>{{ props.title }}</h1>',
      })
    const pageRenderer = new PageRenderer(new LiquidRenderer(registry))

    await expect(
      pageRenderer.render({
        layout: 'layout',
        page: 'page',
        tree: [{ component: 'hero', props: { title: 'Ciao' } }],
        context: {},
      }),
    ).resolves.toBe('<html><body><h1>Ciao</h1></body></html>')
  })

  it('firma e verifica preview a scadenza', () => {
    const service = new PreviewTokenService('a'.repeat(32))
    const token = service.sign({ path: '/it/preview', expiresAt: Date.now() + 10_000 })

    expect(service.verify(token)?.path).toBe('/it/preview')
    expect(service.verify(`${token}x`)).toBeUndefined()
  })
})
