import { describe, expect, it } from 'vitest'

import { readAdminRoute } from './router.js'

describe('admin router', () => {
  it('resolves the main sections', () => {
    expect(readAdminRoute('/')).toEqual({ kind: 'dashboard' })
    expect(readAdminRoute('/content')).toEqual({ kind: 'content' })
    expect(readAdminRoute('/themes')).toEqual({ kind: 'themes' })
    expect(readAdminRoute('/templates')).toEqual({ kind: 'templates' })
    expect(readAdminRoute('/menus')).toEqual({ kind: 'menus' })
    expect(readAdminRoute('/components')).toEqual({ kind: 'components' })
  })

  it('resolves new and existing content editors', () => {
    expect(readAdminRoute('/content/new')).toEqual({ kind: 'content-editor' })
    expect(readAdminRoute('/content/page-123')).toEqual({
      kind: 'content-editor',
      id: 'page-123',
    })
  })

  it('supports an optional /admin deployment prefix', () => {
    expect(readAdminRoute('/admin/content/page%2F123')).toEqual({
      kind: 'content-editor',
      id: 'page/123',
    })
  })
})
