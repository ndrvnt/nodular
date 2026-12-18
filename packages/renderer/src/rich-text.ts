interface RichTextNode {
  readonly type?: unknown
  readonly text?: unknown
  readonly content?: unknown
  readonly attrs?: unknown
  readonly marks?: unknown
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;'
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '"':
        return '&quot;'
      default:
        return '&#39;'
    }
  })
}

function nodes(value: unknown): readonly RichTextNode[] {
  return Array.isArray(value)
    ? value.filter((item): item is RichTextNode => item !== null && typeof item === 'object')
    : []
}

function renderNodes(value: unknown, depth: number): string {
  if (depth > 32) return ''
  return nodes(value)
    .map((node) => renderNode(node, depth + 1))
    .join('')
}

function renderNode(node: RichTextNode, depth: number): string {
  const content = renderNodes(node.content, depth)
  const attrs =
    node.attrs && typeof node.attrs === 'object' ? (node.attrs as Record<string, unknown>) : {}
  const alignment = ['left', 'center', 'right', 'justify'].includes(String(attrs.textAlign))
    ? ` style="text-align: ${attrs.textAlign}"`
    : ''
  switch (node.type) {
    case 'doc':
      return content
    case 'paragraph':
      return `<p${alignment}>${content}</p>`
    case 'heading': {
      const level =
        typeof node.attrs === 'object' && node.attrs !== null && 'level' in node.attrs
          ? node.attrs.level
          : undefined
      return typeof level === 'number' && Number.isInteger(level) && level >= 1 && level <= 6
        ? `<h${level}${alignment}>${content}</h${level}>`
        : `<p${alignment}>${content}</p>`
    }
    case 'bulletList':
      return `<ul>${content}</ul>`
    case 'orderedList':
      return `<ol>${content}</ol>`
    case 'listItem':
      return `<li>${content}</li>`
    case 'blockquote':
      return `<blockquote>${content}</blockquote>`
    case 'codeBlock':
      return `<pre><code>${content}</code></pre>`
    case 'horizontalRule':
      return '<hr>'
    case 'hardBreak':
      return '<br>'
    case 'component': {
      const name =
        typeof node.attrs === 'object' && node.attrs !== null && 'name' in node.attrs
          ? node.attrs.name
          : undefined
      return typeof name === 'string' && /^[a-z][a-z0-9-]*$/.test(name)
        ? `[[component:${name}]]`
        : ''
    }
    case 'text': {
      if (typeof node.text !== 'string') return ''
      let html = escapeHtml(node.text)
      const marks = nodes(node.marks)
      for (const mark of marks) {
        const tag =
          mark.type === 'underline'
            ? 'u'
            : mark.type === 'highlight'
              ? 'mark'
              : mark.type === 'subscript'
                ? 'sub'
                : mark.type === 'superscript'
                  ? 'sup'
                  : mark.type === 'bold'
                    ? 'strong'
                    : mark.type === 'italic'
                      ? 'em'
                      : mark.type === 'strike'
                        ? 's'
                        : mark.type === 'code'
                          ? 'code'
                          : undefined
        if (mark.type === 'link') {
          const attrs =
            mark.attrs && typeof mark.attrs === 'object'
              ? (mark.attrs as Record<string, unknown>)
              : {}
          const href = attrs.href
          if (
            typeof href === 'string' &&
            /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(href) &&
            !Array.from(href).some(
              (character) =>
                character.charCodeAt(0) <= 32 ||
                character.charCodeAt(0) === 127 ||
                character === String.fromCharCode(92),
            )
          ) {
            html = `<a href="${escapeHtml(href)}"${attrs.target === '_blank' ? ' target="_blank" rel="noopener noreferrer"' : ''}>${html}</a>`
          }
        }
        if (tag) html = `<${tag}>${html}</${tag}>`
      }
      return html
    }
    default:
      return ''
  }
}

/** Render TipTap StarterKit JSON without accepting arbitrary HTML or attributes. */
export function renderRichText(value: unknown): string {
  if (!value || typeof value !== 'object') return ''
  return renderNode(value as RichTextNode, 0)
}
