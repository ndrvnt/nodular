import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    exclude: ['**/._*', '**/node_modules/**'],
    include: ['tests/integration/**/*.{test,spec}.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
