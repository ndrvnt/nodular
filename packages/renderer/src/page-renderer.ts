import type { LiquidRenderer } from './liquid-renderer.js'
import type { ComponentNode, PageRenderInput, RenderContext } from './types.js'

export class PageRenderer {
  public constructor(private readonly renderer: LiquidRenderer) {}

  async render(input: PageRenderInput): Promise<string> {
    const components = await this.renderComponents(input.tree, input.context)
    const pageContext: RenderContext = {
      ...input.context,
      components,
      content: components,
    }
    const page = await this.renderer.render(input.page, pageContext)
    return this.renderer.render(input.layout, { ...pageContext, content: page })
  }

  private async renderComponents(
    nodes: readonly ComponentNode[],
    context: RenderContext,
  ): Promise<string> {
    const rendered: string[] = []
    for (const node of nodes) {
      const children = node.children
        ? await this.renderComponents(node.children, context)
        : ''
      rendered.push(
        await this.renderer.render(`component:${node.component}`, {
          ...context,
          props: node.props ?? {},
          children,
        }),
      )
    }
    return rendered.join('')
  }
}
