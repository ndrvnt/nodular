import type { NodularPlugin } from '@nodular/plugin-api'

export const webhooksPlugin: NodularPlugin = {
  manifest: {
    name: '@nodular/plugin-webhooks',
    version: '0.1.0',
    nodular: { pluginApiVersion: '^1.0.0', permissions: ['network:external'] },
  },
  register({ api }) {
    api.addMigration({ id: 'webhooks-0001', up: 'create webhooks configuration' })
  },
}
