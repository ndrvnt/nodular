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
  switch (node.type) {
    case 'doc':
      return content
    case 'paragraph':
      return `<p>${content}</p>`
    case 'heading': {
      const level =
        typeof node.attrs === 'object' && node.attrs !== null && 'level' in node.attrs
          ? node.attrs.level
          : undefined
      return level === 1 || level === 2 || level === 3
        ? `<h${level}>${content}</h${level}>`
        : `<p>${content}</p>`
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
          mark.type === 'bold'
            ? 'strong'
            : mark.type === 'italic'
              ? 'em'
              : mark.type === 'strike'
                ? 's'
                : mark.type === 'code'
                  ? 'code'
                  : undefined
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
