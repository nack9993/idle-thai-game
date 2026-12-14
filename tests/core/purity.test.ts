import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const CORE = join(__dirname, '../../src/core')
const FORBIDDEN = /from ['"](pixi\.js|preact|.*\/(render|ui|app|platform)\/)/

describe('core purity', () => {
  it('has core files to check', () => {
    expect(readdirSync(CORE).filter((f) => f.endsWith('.ts')).length).toBeGreaterThan(0)
  })

  it('never imports renderer, UI, app or platform code', () => {
    for (const f of readdirSync(CORE).filter((f) => f.endsWith('.ts'))) {
      expect(readFileSync(join(CORE, f), 'utf8'), f).not.toMatch(FORBIDDEN)
    }
  })
})
