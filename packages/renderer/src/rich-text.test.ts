import { describe, expect, it } from 'vitest'

import { renderRichText } from './rich-text.js'

describe('TipTap rich text rendering', () => {
  it('renders paragraphs, headings and inline formatting', () => {
    expect(
      renderRichText({
        type: 'doc',
        content: [
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Titolo' }] },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Ciao', marks: [{ type: 'bold' }] }],
          },
        ],
      }),
    ).toBe('<h2>Titolo</h2><p><strong>Ciao</strong></p>')
  })

  it('renders alignment, links and added marks while rejecting unsafe attributes', () => {
    const text = (href: string) => ({
      type: 'text',
      text: 'Link',
      marks: [{ type: 'link', attrs: { href, target: '_blank' } }, { type: 'underline' }],
    })
    expect(
      renderRichText({
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 6, textAlign: 'center' },
            content: [text('/pagina?a=1&b=2')],
          },
          {
            type: 'paragraph',
            attrs: { textAlign: 'right' },
            content: [
              { type: 'text', text: '2', marks: [{ type: 'superscript' }, { type: 'highlight' }] },
            ],
          },
          {
            type: 'paragraph',
            attrs: { textAlign: 'left;color:red' },
            content: [text('javascript:alert(1)'), text('//unsafe.test'), text('/\\unsafe.test')],
          },
        ],
      }),
    ).toBe(
      '<h6 style="text-align: center"><u><a href="/pagina?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">Link</a></u></h6><p style="text-align: right"><mark><sup>2</sup></mark></p><p><u>Link</u><u>Link</u><u>Link</u></p>',
    )
  })

  it('escapes text and ignores arbitrary nodes and attributes', () => {
    expect(
      renderRichText({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: { onclick: 'alert(1)' },
            content: [{ type: 'text', text: '<img src=x onerror=alert(1)>' }],
          },
          { type: 'script', text: 'alert(1)' },
        ],
      }),
    ).toBe('<p>&lt;img src=x onerror=alert(1)&gt;</p>')
  })
})
