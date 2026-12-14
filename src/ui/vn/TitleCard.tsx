import { useEffect, useState } from 'preact/hooks'
import { feedback } from '../../app/feedback'
import { AUNTIE_SWAP, vendorFrame } from '../../art/characters'
import { CAT, CAT_BLINK } from '../../art/pixels'
import logoUrl from '../../assets/logo.webp'
import { t } from '../i18n'
import { PixelIcon } from '../PixelIcon'
import { reducedMotion } from './useDialogue'

/** Art pixels to CSS pixels for the title card's characters. */
const SPRITE_SCALE = 5

/** Scene 5 over the live shop: the logo, the pair behind their counter with the cat, and the start button. */
export function TitleCard({ onStart }: { onStart: () => void }) {
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (reducedMotion()) return
    const id = setInterval(() => setTick((n) => n + 1), 200)
    return () => clearInterval(id)
  }, [])
  const chef = vendorFrame({ anim: 'cheer', frame: tick, mood: 'happy' })
  const partner = vendorFrame({ anim: 'cheer', frame: tick + 2, mood: 'happy', who: 'auntie' })
  const blink = tick % 16 === 15
  return (
    <div class="story-card">
      <div class="story-card-head">
        <img class="story-logo" src={logoUrl} alt={t('gameTitle')} width={960} height={640} draggable={false} />
        <p class="story-sub">{t('storyTitleSub')}</p>
      </div>
      <div class="story-crew">
        <div class="story-crew-row">
          <PixelIcon sprite={chef} scale={SPRITE_SCALE} />
          <PixelIcon sprite={partner} swap={AUNTIE_SWAP} scale={SPRITE_SCALE} />
        </div>
        <div class="story-counter">
          <span class="fx-steam on-counter">
            <i />
            <i />
            <i />
          </span>
        </div>
        <PixelIcon sprite={blink ? CAT_BLINK : CAT} scale={SPRITE_SCALE} class="story-cat" />
      </div>
      <button
        class="btn go story-start"
        onClick={(e) => {
          e.stopPropagation()
          feedback.emit('unlock')
          onStart()
        }}
      >
        <span class="story-start-text">[ {t('storyStart')} ]</span>
      </button>
    </div>
  )
}
