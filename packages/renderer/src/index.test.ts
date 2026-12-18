import { describe, expect, it } from 'vitest'

import { LiquidRenderer } from './liquid-renderer.js'
import { PageRenderer } from './page-renderer.js'
import { PreviewTokenService } from './preview.js'
import { renderRichText } from './rich-text.js'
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

  it('risolve riferimenti nel template e nel rich text e carica lo script una sola volta', async () => {
    const registry = new TemplateRegistry()
      .register({
        manifest: { name: 'layout', type: 'layout', file: 'layout.liquid' },
        source: '<html><body>{{ content | raw }}</body></html>',
      })
      .register({
        manifest: { name: 'page', type: 'page', file: 'page.liquid' },
        source: '{{ page.body_html | raw }}[[component:counter]]',
      })
      .register({
        manifest: {
          name: 'component:counter',
          type: 'component',
          file: 'counter.liquid',
          script: 'counter.js',
        },
        source: '<button>+</button>',
        scriptSource: 'document.body.dataset.ready = "yes"',
      })
    const body = renderRichText({
      type: 'doc',
      content: [{ type: 'component', attrs: { name: 'counter' } }],
    })
    const html = await new PageRenderer(new LiquidRenderer(registry)).render({
      layout: 'layout',
      page: 'page',
      tree: [],
      context: { page: { body_html: body } },
    })
    expect(html.match(/<button>\+<\/button>/g)).toHaveLength(2)
    expect(html.match(/<script type="module"/g)).toHaveLength(1)
    expect(html).toContain('/api/public/v1/components/counter.js')
  })

  it('rifiuta componenti ricorsivi', async () => {
    const registry = new TemplateRegistry()
      .register({
        manifest: { name: 'layout', type: 'layout', file: 'layout' },
        source: '{{ content | raw }}',
      })
      .register({
        manifest: { name: 'page', type: 'page', file: 'page' },
        source: '[[component:loop]]',
      })
      .register({
        manifest: { name: 'component:loop', type: 'component', file: 'loop' },
        source: '[[component:loop]]',
      })
    await expect(
      new PageRenderer(new LiquidRenderer(registry)).render({
        layout: 'layout',
        page: 'page',
        tree: [],
        context: {},
      }),
    ).rejects.toThrow('Recursive component')
  })

  it('permette un ciclo con proprietà opzionali assenti usando default', async () => {
    const registry = new TemplateRegistry().register({
      manifest: { name: 'component:list', type: 'component', file: 'list.liquid' },
      source:
        "{% assign items = props.items | default: '' %}{% for item in items %}{{ item }}{% endfor %}",
    })
    const renderer = new LiquidRenderer(registry)
    await expect(renderer.render('component:list', { props: {} })).resolves.toBe('')
    await expect(
      renderer.render('component:list', { props: { items: ['Uno', '<Due>'] } }),
    ).resolves.toBe('Uno&lt;Due&gt;')
  })

  it('firma e verifica preview a scadenza', () => {
    const service = new PreviewTokenService('a'.repeat(32))
    const token = service.sign({ path: '/it/preview', expiresAt: Date.now() + 10_000 })

    expect(service.verify(token)?.path).toBe('/it/preview')
    expect(service.verify(`${token}x`)).toBeUndefined()
  })
})
