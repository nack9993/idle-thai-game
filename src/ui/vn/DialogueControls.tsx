import { t } from '../i18n'

export type ControlId = 'log' | 'auto' | 'skip' | 'save' | 'load' | 'prefs'

const BUTTONS: { id: ControlId; icon: string; label: 'vnLog' | 'vnAuto' | 'vnSkip' | 'vnSave' | 'vnLoad' | 'vnPrefs' }[] = [
  { id: 'log', icon: '☰', label: 'vnLog' },
  { id: 'auto', icon: '▶', label: 'vnAuto' },
  { id: 'skip', icon: '▶▶', label: 'vnSkip' },
  { id: 'save', icon: '⬇', label: 'vnSave' },
  { id: 'load', icon: '⬆', label: 'vnLoad' },
  { id: 'prefs', icon: '⚙', label: 'vnPrefs' },
]

/** The row under the dialogue box. Taps here never advance the line. */
export function DialogueControls({ auto, onPick }: { auto: boolean; onPick: (id: ControlId) => void }) {
  return (
    <nav class="vn-controls" onClick={(e) => e.stopPropagation()}>
      {BUTTONS.map((b) => (
        <button
          key={b.id}
          class={`vn-ctl${b.id === 'auto' && auto ? ' on' : ''}`}
          aria-pressed={b.id === 'auto' ? auto : undefined}
          onClick={() => onPick(b.id)}
        >
          <span class="vn-ctl-icon" aria-hidden="true">
            {b.icon}
          </span>
          <span class="vn-ctl-label">{t(b.label)}</span>
        </button>
      ))}
    </nav>
  )
}
