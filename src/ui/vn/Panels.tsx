import { useEffect, useRef } from 'preact/hooks'
import type { LogEntry } from '../../app/dialogue'
import { AUTO_DELAY, TEXT_SPEED } from '../../app/vnPrefs'
import { CHARACTERS } from '../../story/characters'
import { t } from '../i18n'
import { setVnPrefs, vnPrefs } from './prefs'
import { tx } from './text'

/** A sheet over the scene; tapping outside or Close shuts it. */
function Sheet({ title, onClose, children, class: cls }: { title: string; onClose: () => void; children: preact.ComponentChildren; class?: string }) {
  return (
    <div class="vn-scrim" onClick={(e) => (e.stopPropagation(), onClose())}>
      <section class={`vn-sheet${cls ? ` ${cls}` : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header class="vn-sheet-head">
          <h2>{title}</h2>
          <button class="vn-x" onClick={onClose} aria-label={t('vnClose')}>
            ✕
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

/** Everything said so far, newest at the bottom, scrolled there on open. */
export function HistoryPanel({ entries, onClose }: { entries: readonly LogEntry[]; onClose: () => void }) {
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight })
  }, [])
  return (
    <Sheet title={t('vnHistory')} onClose={onClose} class="log">
      <ol class="vn-log" ref={list}>
        {entries.map((e) => (
          <li key={`${e.pos.scene}-${e.pos.line}`} class={e.speaker ? '' : 'narrator'}>
            {e.speaker && <b>{tx(CHARACTERS[e.speaker].name)}</b>}
            <span>{tx(e.text)}</span>
          </li>
        ))}
      </ol>
    </Sheet>
  )
}

function Slider({ label, value, min, max, step, show, onInput }: { label: string; value: number; min: number; max: number; step: number; show: string; onInput: (v: number) => void }) {
  return (
    <label class="vn-pref">
      <span class="vn-pref-row">
        <span>{label}</span>
        <output>{show}</output>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onInput={(e) => onInput(Number((e.target as HTMLInputElement).value))} />
    </label>
  )
}

export function PrefsPanel({ onClose }: { onClose: () => void }) {
  const p = vnPrefs.value
  const pct = (v: number) => `${Math.round(v * 100)}%`
  return (
    <Sheet title={t('vnPrefs')} onClose={onClose}>
      <Slider
        label={t('vnTextSpeed')}
        value={p.textSpeed}
        min={TEXT_SPEED.min}
        max={TEXT_SPEED.max}
        step={2}
        show={p.textSpeed ? `${p.textSpeed}/s` : t('vnInstant')}
        onInput={(v) => setVnPrefs({ textSpeed: v })}
      />
      <Slider
        label={t('vnAutoDelay')}
        value={p.autoDelaySec}
        min={AUTO_DELAY.min}
        max={AUTO_DELAY.max}
        step={0.2}
        show={`${p.autoDelaySec.toFixed(1)}s`}
        onInput={(v) => setVnPrefs({ autoDelaySec: v })}
      />
      <Slider label={t('vnMusicVol')} value={p.musicVol} min={0} max={1} step={0.05} show={pct(p.musicVol)} onInput={(v) => setVnPrefs({ musicVol: v })} />
      <Slider label={t('vnSfxVol')} value={p.sfxVol} min={0} max={1} step={0.05} show={pct(p.sfxVol)} onInput={(v) => setVnPrefs({ sfxVol: v })} />
    </Sheet>
  )
}

export function ConfirmSkip({ onSkip, onClose }: { onSkip: () => void; onClose: () => void }) {
  return (
    <Sheet title={t('vnSkipAsk')} onClose={onClose} class="confirm">
      <p class="vn-confirm-body">{t('vnSkipBody')}</p>
      <div class="vn-confirm-row">
        <button class="btn" onClick={onClose}>
          {t('vnKeepWatching')}
        </button>
        <button class="btn go" onClick={onSkip}>
          {t('vnSkipYes')} ▸▸
        </button>
      </div>
    </Sheet>
  )
}
