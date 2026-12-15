import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { hairSave } from './tools/hairSave'

export default defineConfig({
  plugins: [preact(), hairSave()],
  test: { include: ['tests/**/*.test.ts'] },
} as never)
