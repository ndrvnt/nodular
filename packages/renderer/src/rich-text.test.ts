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
