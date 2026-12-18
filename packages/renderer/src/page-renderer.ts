import type { LiquidRenderer } from './liquid-renderer.js'
import type { ComponentNode, PageRenderInput, RenderContext } from './types.js'

export class PageRenderer {
  public constructor(
    private readonly renderer: LiquidRenderer,
    private readonly componentScriptBasePath = '/api/public/v1/components',
  ) {}

  async render(input: PageRenderInput): Promise<string> {
    const used = new Set<string>()
    const components = await this.renderComponents(input.tree, input.context, used)
    const pageContext: RenderContext = {
      ...input.context,
      components,
      content: components,
    }
    const page = await this.renderer.render(input.page, pageContext)
    const layout = await this.renderer.render(input.layout, { ...pageContext, content: page })
    const html = await this.expandReferences(layout, pageContext, used, [])
    const scripts = [...used]
      .filter((name) => this.renderer.registry.get(`component:${name}`).scriptSource)
      .map(
        (name) =>
          `<script type="module" src="${this.componentScriptBasePath}/${encodeURIComponent(name)}.js"></script>`,
      )
      .join('')
    return scripts && /<\/body\s*>/i.test(html)
      ? html.replace(/<\/body\s*>/i, `${scripts}$&`)
      : html + scripts
  }

  private async renderComponents(
    nodes: readonly ComponentNode[],
    context: RenderContext,
    used: Set<string>,
  ): Promise<string> {
    const rendered: string[] = []
    for (const node of nodes) {
      const children = node.children
        ? await this.renderComponents(node.children, context, used)
        : ''
      rendered.push(
        await this.renderComponent(
          node.component,
          { ...context, props: node.props ?? {}, children },
          used,
          [],
        ),
      )
    }
    return rendered.join('')
  }

  private async renderComponent(
    name: string,
    context: RenderContext,
    used: Set<string>,
    stack: readonly string[],
  ): Promise<string> {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`Invalid component: ${name}`)
    if (stack.includes(name))
      throw new Error(`Recursive component: ${[...stack, name].join(' -> ')}`)
    const template = this.renderer.registry.get(`component:${name}`)
    if (template.manifest.type !== 'component') throw new Error(`Invalid component: ${name}`)
    used.add(name)
    const props =
      context.props && typeof context.props === 'object' && !Array.isArray(context.props)
        ? (context.props as Record<string, unknown>)
        : {}
    const componentContext = {
      ...context,
      children: context.children ?? '',
      props: { ...template.manifest.defaultProps, ...props },
    }
    const html = await this.renderer.render(template.manifest.name, componentContext)
    return this.expandReferences(html, componentContext, used, [...stack, name])
  }

  private async expandReferences(
    html: string,
    context: RenderContext,
    used: Set<string>,
    stack: readonly string[],
  ): Promise<string> {
    const pattern = /\[\[component:([a-z][a-z0-9-]*)\]\]/g
    let result = ''
    let offset = 0
    for (const match of html.matchAll(pattern)) {
      const index = match.index ?? 0
      result += html.slice(offset, index)
      result += await this.renderComponent(
        match[1]!,
        { ...context, props: {}, children: '' },
        used,
        stack,
      )
      offset = index + match[0].length
    }
    return result + html.slice(offset)
  }
}
