import type { NodularPlugin } from '@nodular/plugin-api'

export const manifest = {
  name: '@nodular/plugin-seo',
  version: '0.1.0',
  nodular: {
    pluginApiVersion: '^1.0.0',
    adminApiVersion: '^1.0.0',
    permissions: ['content:read', 'admin:content-editor'] as const,
    adminExtensions: ['admin:content-editor'] as const,
  },
} as const

export const seoPlugin: NodularPlugin = {
  manifest,
  register({ api }) {
    api.addFunction('seoTitle', (title: unknown) => String(title ?? ''))
    api.addAdminExtension({ id: 'seo.fields', slot: 'admin:content-editor', module: './admin.js' })
  },
}
