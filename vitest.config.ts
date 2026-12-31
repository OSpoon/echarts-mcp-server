import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // Native font discovery and subprocess startup are slower on Windows runners.
    testTimeout: 15000,
  },
})
