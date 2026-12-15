import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { runBot } from '../src/core/bot'

const { values } = parseArgs({ options: { hours: { type: 'string', default: '2' }, taps: { type: 'string', default: '2' }, seed: { type: 'string', default: '1' }, boosts: { type: 'boolean', default: false }, 'farm-every': { type: 'string', default: '150' } } })
const report = runBot({ seconds: Number(values.hours) * 3600, tapsPerSec: Number(values.taps), seed: Number(values.seed), claimBoosts: values.boosts, farmEverySec: Number(values['farm-every']) })

writeFileSync('sim-out.csv', ['t,cash,runEarned', ...report.samples.map((r) => `${r.t},${r.cash},${r.runEarned}`)].join('\n'))
const fmt = (s?: number) => (s === undefined || s === null ? '—' : `${(s / 60).toFixed(1)} min`)
let prev = 0
for (const [id, t] of Object.entries(report.unlockTimesSec)) {
  console.log(`${id.padEnd(10)} unlocked at ${fmt(t)} (gap ${fmt(t - prev)})`)
  prev = t
}
console.log(`first prestige ready: ${fmt(report.firstPrestigeReadySec ?? undefined)}`)
console.log(`farmCoverage: ${(report.farmCoverage * 100).toFixed(0)}%`)
console.log(`final runEarned: ${report.samples.at(-1)?.runEarned}`)
