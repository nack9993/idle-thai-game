import { signal } from '@preact/signals'
import { h, render } from 'preact'
import { DAY_SEC, LOCATIONS, UPGRADE_IDS } from '../../core/data'
import { dayNumber, hourOfDay } from '../../core/daytime'
import { BOOST_IDS, spawnVisitor } from '../../core/boosts'
import { D } from '../../core/decimal'
import { act, controller, storyOpen, version } from '../store'
import { extraTime, withHour } from './devTime'
import { restartTutorial } from '../Tutorial'
import './dev.css'

/** How many times faster than real time the world clock runs. */
const timeScale = signal(1)
const open = signal(false)

const HOURS: [number, string][] = [
  [6, 'เช้า'],
  [12, 'เที่ยง'],
  [18, 'พลบ'],
  [0, 'คืน'],
]
const SPEEDS = [1, 10, 60]
const CASH: [number, string][] = [
  [1e3, '+1K'],
  [1e6, '+1M'],
  [1e9, '+1B'],
]

function clock(t: number): string {
  const hour = hourOfDay(t)
  const hh = Math.floor(hour)
  const mm = Math.floor((hour - hh) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

function DevPanel() {
  void version.value
  const s = controller().state
  if (!open.value) {
    // The button would sit on the story's dialogue; the ` key still opens the panel there.
    if (storyOpen.value) return null
    return (
      <button class="dev-toggle" onClick={() => (open.value = true)} aria-label="Open dev tools (`)">
        DEV
      </button>
    )
  }
  const hour = hourOfDay(s.worldTimeSec)
  return (
    <aside class="dev-panel" aria-label="Dev tools">
      <header class="dev-head">
        <span>DEV</span>
        <span class="dev-clock">
          วันที่ {dayNumber(s.worldTimeSec)} · {clock(s.worldTimeSec)}
        </span>
        <button class="dev-x" onClick={() => (open.value = false)} aria-label="Close dev tools">
          ×
        </button>
      </header>

      <label class="dev-row">
        <span class="dev-label">เวลา</span>
        <input
          type="range"
          min={0}
          max={24}
          step={0.25}
          value={hour}
          onInput={(e) => act((st) => (st.worldTimeSec = withHour(st.worldTimeSec, Number(e.currentTarget.value))))}
        />
      </label>
      <div class="dev-row">
        {HOURS.map(([h, label]) => (
          <button key={h} onClick={() => act((st) => (st.worldTimeSec = withHour(st.worldTimeSec, h)))}>
            {label}
          </button>
        ))}
        <button onClick={() => act((st) => (st.worldTimeSec += DAY_SEC))}>+1 วัน</button>
      </div>

      <div class="dev-row" role="group" aria-label="Clock speed">
        <span class="dev-label">ความเร็วเวลา</span>
        {SPEEDS.map((x) => (
          <button key={x} aria-pressed={timeScale.value === x} onClick={() => (timeScale.value = x)}>
            x{x}
          </button>
        ))}
      </div>

      <div class="dev-row">
        <span class="dev-label">เงิน</span>
        {CASH.map(([n, label]) => (
          <button key={n} onClick={() => act((st) => (st.cash = st.cash.add(D(n))))}>
            {label}
          </button>
        ))}
      </div>

      <div class="dev-row" role="group" aria-label="Location">
        <span class="dev-label">ทำเล</span>
        {LOCATIONS.map((l, i) => (
          <button key={l.id} aria-pressed={s.locationIndex === i} onClick={() => act((st) => (st.locationIndex = i))}>
            {l.nameTh}
          </button>
        ))}
      </div>

      <div class="dev-row" role="group" aria-label="Visitors">
        <span class="dev-label">ผู้มาเยือน</span>
        {BOOST_IDS.map((id) => (
          <button
            key={id}
            onClick={() =>
              act((st) => {
                st.visitor = null
                spawnVisitor(st, id)
              })
            }
          >
            {id}
          </button>
        ))}
      </div>

      <div class="dev-row">
        <span class="dev-label">Tutorial</span>
        <button onClick={restartTutorial}>เริ่มใหม่</button>
        <button onClick={() => (storyOpen.value = 'replay')}>เล่นเรื่องราว</button>
      </div>

      <div class="dev-row">
        <span class="dev-label">ตกแต่ง</span>
        {[0, 1, 2, 3].map((tier) => (
          <button key={tier} onClick={() => act((st) => UPGRADE_IDS.forEach((id) => (st.upgrades[id] = tier)))}>
            T{tier}
          </button>
        ))}
      </div>
    </aside>
  )
}

/** Dev-only: call from main behind import.meta.env.DEV so none of this ships. */
export function mountDevPanel(): (dtSec: number) => void {
  const host = document.createElement('div')
  host.id = 'dev'
  document.body.appendChild(host)
  render(h(DevPanel, {}), host)
  window.addEventListener('keydown', (e) => {
    if (e.key === '`') open.value = !open.value
  })
  // Runs the world clock faster; the rest of the sim keeps real time.
  return (dtSec) => {
    const extra = extraTime(dtSec, timeScale.value)
    if (extra > 0) controller().state.worldTimeSec += extra
  }
}
