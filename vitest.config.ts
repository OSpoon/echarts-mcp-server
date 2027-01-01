import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Native font discovery and subprocess startup are slower on Windows runners.
    testTimeout: 15000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/cli.ts', 'src/index.ts'],
      thresholds: {
        statements: 98,
        branches: 95,
        functions: 98,
        lines: 98,
      },
    },
  },
})
