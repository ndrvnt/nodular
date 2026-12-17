import { describe, expect, it } from 'vitest'

import { LiquidRenderer, PageRenderer, loadTheme, renderRichText } from '@nodular/renderer'

describe('starter page template', () => {
  it('shows the saved TipTap body in the public article', async () => {
    const registry = await loadTheme(
      new URL('../../../../themes/starter/nodular.theme.json', import.meta.url),
    )
    const renderer = new PageRenderer(new LiquidRenderer(registry))
    const html = await renderer.render({
      layout: 'layout:default',
      page: 'page:default',
      tree: [],
      context: {
        page: {
          title: 'Pagina',
          locale: 'it-IT',
          slug: 'pagina',
          body_html: renderRichText({
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Testo pubblico' }] }],
          }),
        },
        seo: { title: 'Pagina' },
        content_for_head: '',
        navigation: { main: '' },
      },
    })
    expect(html).toContain('<article data-content-type="page">')
    expect(html).toContain('<p>Testo pubblico</p>')
  })

  it('loads the About and Contacts examples', async () => {
    const registry = await loadTheme(
      new URL('../../../../themes/starter/nodular.theme.json', import.meta.url),
    )
    const renderer = new PageRenderer(new LiquidRenderer(registry))
    for (const [template, className] of [
      ['page:about', 'page-about'],
      ['page:contact', 'page-contact'],
    ] as const) {
      const html = await renderer.render({
        layout: 'layout:default',
        page: template,
        tree: [],
        context: {
          page: { title: 'Esempio', locale: 'it-IT', body_html: '<p>Contenuto</p>' },
          seo: { title: 'Esempio' },
          content_for_head: '',
          navigation: { main: '' },
        },
      })
      expect(html).toContain(`class="${className}"`)
      expect(html).toContain('<p>Contenuto</p>')
    }
  })

  it('renders a component reference without explicit props', async () => {
    const registry = await loadTheme(
      new URL('../../../../themes/starter/nodular.theme.json', import.meta.url),
    )
    const renderer = new PageRenderer(new LiquidRenderer(registry))
    const html = await renderer.render({
      layout: 'layout:default',
      page: 'page:default',
      tree: [],
      context: {
        page: { title: 'Esempio', locale: 'it-IT', body_html: '[[component:hero]]' },
        seo: { title: 'Esempio' },
        content_for_head: '',
        navigation: { main: '' },
      },
    })
    expect(html).toContain('<section class="hero">')
  })
})
