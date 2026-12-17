import { describe, expect, it } from 'vitest'

import { AuthorizationEngine } from './index.js'

describe('authorization', () => {
  it('combina ruoli diretti e gruppi', () => {
    const engine = new AuthorizationEngine(
      new Map([
        ['editor', { id: 'editor', name: 'Editor', permissions: ['content:*'] }],
      ]),
      new Map([['news', { id: 'news', name: 'News', roleIds: ['editor'] }]]),
    )

    expect(
      engine.can(
        { userId: 'u1', roleIds: [], groupIds: ['news'], locales: ['it-IT'] },
        { permission: 'content:publish', locale: 'it-IT' },
      ),
    ).toBe(true)
  })
})
