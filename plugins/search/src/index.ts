import type { NodularPlugin } from '@nodular/plugin-api'

export const searchPlugin: NodularPlugin = {
  manifest: {
    name: '@nodular/plugin-search',
    version: '0.1.0',
    nodular: { pluginApiVersion: '^1.0.0', permissions: ['content:read'] },
  },
  register({ api }) {
    api.addRoute({ method: 'GET', path: '/api/public/v1/search', handler: 'search' })
  },
}
