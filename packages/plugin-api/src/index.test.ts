import { describe, expect, it } from 'vitest'

import { pluginApiVersion } from './index.js'

describe('plugin-api', () => {
  it('espone la versione del contratto', () => {
    expect(pluginApiVersion).toBe('1.0.0')
  })
})
