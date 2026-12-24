import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  // Each file has a database of its own. Two files at a time is what an ordinary laptop can carry.
  test: { testTimeout: 20_000, hookTimeout: 30_000, maxWorkers: 2 },
})
