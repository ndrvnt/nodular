export type TemplateType = 'layout' | 'page' | 'partial' | 'component'

export interface TemplateManifest {
  readonly name: string
  readonly type: TemplateType
  readonly file: string
  readonly script?: string
  readonly defaultProps?: Readonly<Record<string, unknown>>
  readonly regions?: readonly string[]
  readonly supports?: readonly string[]
}

export interface TemplateSource {
  readonly manifest: TemplateManifest
  readonly source: string
  readonly scriptSource?: string
}

export interface ThemeManifest {
  readonly name: string
  readonly version: string
  readonly templates: readonly TemplateManifest[]
  readonly tokens?: Readonly<Record<string, string>>
  readonly assets?: readonly string[]
}

export interface RenderContext {
  readonly [key: string]: unknown
}

export interface ComponentNode {
  readonly component: string
  readonly props?: Readonly<Record<string, unknown>>
  readonly children?: readonly ComponentNode[]
}

export interface PageRenderInput {
  readonly layout: string
  readonly page: string
  readonly tree: readonly ComponentNode[]
  readonly context: RenderContext
}
