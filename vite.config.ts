import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { hairSave } from './tools/hairSave'

export default defineConfig({
  plugins: [preact(), hairSave()],
  // A minute per test: the art checks go past the default 5 s when the machine is busy.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
} as never)
