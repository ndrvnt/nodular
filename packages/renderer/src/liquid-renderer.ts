import { Liquid } from 'liquidjs'

import type { TemplateRegistry } from './registry.js'
import type { RenderContext } from './types.js'

export interface TemplateRenderer {
  render(template: string, context: RenderContext): Promise<string>
}

export class LiquidRenderer implements TemplateRenderer {
  private readonly engine: Liquid

  public constructor(public readonly registry: TemplateRegistry) {
    this.engine = new Liquid({
      strictVariables: true,
      lenientIf: true,
      ownPropertyOnly: true,
      dynamicPartials: false,
      outputEscape: 'escape',
      fs: registry,
    })
  }

  async render(template: string, context: RenderContext): Promise<string> {
    const source = this.registry.get(template).source
    return this.engine.parseAndRender(source, context)
  }

  validate(source: string): void {
    this.engine.parse(source)
  }
}
