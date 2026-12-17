import { feedback } from '../app/feedback'
import { type ProductId, type ShopOutcome, WARP_HOURS, WARP_IDS, type WarpId } from '../app/shop'
import { TUTORIAL_DONE } from '../app/tutorial'
import { CHECK, COIN, ICON, type Sprite } from '../art/pixels'
import { hasPerk, isPerkId, timeWarpCash } from '../core/perks'
import { track } from '../platform/analytics'
import { formatCash } from './format'
import { type I18nKey, t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { localStorageStore } from '../platform/storage'
import { controller, GIFT_SEEN_KEY, giftSeen, giftShopOpen, shop, shopNotice, starterOfferOpen, tutorialStep, version, warpNotice } from './store'

const NAME: Record<ProductId, () => string> = {
  starter: () => t('starterName'),
  vip: () => t('vipName'),
  doubleIncome: () => t('doubleName'),
  warp4: () => warpName('warp4'),
  warp12: () => warpName('warp12'),
  warp24: () => warpName('warp24'),
}

function warpName(id: WarpId): string {
  return t('warpHours').replace('{n}', String(WARP_HOURS[id]))
}

/** Tells the player how a purchase or restore ended; a cancelled one needs no words. */
export function announce(r: ShopOutcome): void {
  if (r.kind === 'cancelled') return
  if (r.kind === 'pending') {
    starterOfferOpen.value = false
    shopNotice.value = { ok: false, title: t('buyPendingTitle'), body: t('buyPendingBody') }
    return
  }
  if (r.kind === 'failed') {
    feedback.emit('deny')
    shopNotice.value = { ok: false, title: t('buyFailedTitle'), body: t('buyFailedBody') }
    return
  }
  if (r.kind === 'restored') {
    feedback.emit(r.count ? 'boost' : 'deny')
    shopNotice.value = r.count
      ? { ok: true, title: t('restoredTitle'), body: t('restoredBody') }
      : { ok: false, title: t('restoredNoneTitle'), body: t('restoredNoneBody') }
    return
  }
  starterOfferOpen.value = false
  if (r.paid) {
    feedback.emit('coins')
    // Back to the shop, where the new balance is in view. A perk stays, to show as owned.
    giftShopOpen.value = false
    shopNotice.value = warpNotice(r.paid)
    return
  }
  feedback.emit('boost')
  shopNotice.value = { ok: true, title: t('thanksTitle'), body: t(`thanks_${r.id}` as I18nKey) }
}

function BuyButton({ id, wide }: { id: ProductId; wide?: boolean }) {
  if (!shop) return null
  const s = controller().state
  const owned = isPerkId(id) && hasPerk(s, id)
  const busy = shop.busy()
  const price = shop.price(id)
  const label = owned ? t('owned') : `${t('buyVerb')} ${NAME[id]()} ${price ?? ''}`
  return (
    <button
      class={`btn buy gift-buy${wide ? ' wide' : ''}`}
      aria-label={label}
      disabled={busy !== null || !shop.canBuy(id)}
      onClick={() => void shop!.buy(id).then((r) => {
        track('iap_result', { product: id, outcome: r.kind })
        announce(r)
      })}
    >
      {owned ? (
        <span class="btn-verb gift-owned"><PixelIcon sprite={CHECK} scale={2} />{t('owned')}</span>
      ) : busy === id ? (
        <span class="btn-verb">{t('buying')}</span>
      ) : (
        <span class="btn-price">{price ?? '…'}</span>
      )}
    </button>
  )
}

function PerkRow({ id, icon, desc }: { id: ProductId; icon: Sprite; desc: string }) {
  return (
    <li class="row">
      <span class="slot"><PixelIcon sprite={icon} scale={3} /></span>
      <div class="info">
        <b>{NAME[id]()}</b>
        <small>{desc}</small>
      </div>
      <BuyButton id={id} />
    </li>
  )
}

/** Opens the store, under the cash and seat bars; hidden during the tutorial and without a store. */
export function GiftButton() {
  if (!shop || tutorialStep.value < TUTORIAL_DONE) return null
  return (
    <button
      class={`street-btn gift-btn${giftSeen.value ? '' : ' lit'}`}
      aria-haspopup="dialog"
      onClick={() => {
        feedback.emit('open')
        giftShopOpen.value = true
        giftSeen.value = true
        void localStorageStore.set(GIFT_SEEN_KEY, '1')
        track('iap_view', { source: 'shop' })
        // Prices may not have loaded at launch.
        void shop!.sync()
      }}
    >
      <span class="slot-label">{t('giftShop')}</span>
    </button>
  )
}

/** Everything sold for real money. */
export function GiftShop() {
  void version.value
  const { item: open, leaving } = usePresence(giftShopOpen.value || null)
  if (!shop || !open) return null
  const s = controller().state
  const busy = shop.busy()
  const close = () => {
    if (shop!.busy() || leaving) return
    feedback.emit('close')
    giftShopOpen.value = false
  }
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <section class="panel gift-shop" role="dialog" aria-labelledby="gift-title">
        <h2 id="gift-title" class="panel-title">
          <PixelIcon sprite={ICON.gift} scale={2} />
          {t('giftShop')}
          <button class="close" aria-label={t('close')} disabled={busy !== null} onClick={close}>
            <PixelIcon sprite={ICON.close} scale={2} />
          </button>
        </h2>
        <div class="awning" aria-hidden="true" />
        <div class="panel-body scroll">
          <div class="gift-starter">
            <span class="slot"><PixelIcon sprite={ICON.gift} scale={3} /></span>
            <div class="info">
              <b>{t('starterName')}</b>
              <small>{t('starterManager')}<br />{t('starterOffline')}</small>
            </div>
            <BuyButton id="starter" />
          </div>
          <h3 class="gift-head">{t('shopForever')}</h3>
          <ul class="list">
            <PerkRow id="vip" icon={ICON.crown} desc={t('vipDesc')} />
            <PerkRow id="doubleIncome" icon={COIN} desc={t('doubleDesc')} />
          </ul>
          <h3 class="gift-head">{t('warpTitle')}</h3>
          <ul class="warps">
            {WARP_IDS.map((id) => (
              <li key={id} class="warp">
                {id === 'warp24' && <span class="warp-tag">{t('bestValue')}</span>}
                <b>{warpName(id)}</b>
                <PixelIcon sprite={ICON.clock} scale={3} />
                <span class="warp-cash">+{formatCash(timeWarpCash(s, WARP_HOURS[id]))}</span>
                <BuyButton id={id} />
              </li>
            ))}
          </ul>
          <button class="gift-link" disabled={busy !== null} onClick={() => void shop!.restore().then(announce)}>
            {t(busy === 'restore' ? 'restoring' : 'restore')}
          </button>
        </div>
      </section>
    </div>
  )
}

/** The starter pack, offered once (see app/starterOffer). */
export function StarterOfferModal() {
  void version.value
  const { item: open, leaving } = usePresence(starterOfferOpen.value || null)
  if (!shop || !open) return null
  const close = () => {
    if (shop!.busy() || leaving) return
    feedback.emit('close')
    starterOfferOpen.value = false
  }
  const perk = (icon: Sprite, name: I18nKey, sub: I18nKey) => (
    <li>
      <span class="slot"><PixelIcon sprite={icon} scale={3} /></span>
      <div class="info">
        <b>{t(name)}</b>
        <small>{t(sub)}</small>
      </div>
    </li>
  )
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`}>
      <div class="panel modal starter-offer" role="dialog" aria-labelledby="starter-title">
        <div class="awning" aria-hidden="true" />
        <div class="panel-body">
          <PixelIcon sprite={ICON.gift} scale={7} />
          <h2 id="starter-title">{t('starterName')}</h2>
          <ul>
            {perk(ICON.manager, 'starterManager', 'starterManagerSub')}
            {perk(ICON.clock, 'starterOffline', 'starterOfflineSub')}
          </ul>
          <BuyButton id="starter" wide />
          <button class="gift-link later" disabled={shop.busy() !== null} onClick={close}>{t('later')}</button>
        </div>
      </div>
    </div>
  )
}

const SPARKS = 10

/** The cash a time-warp paid, with coins flying out from behind it once. */
function CashIn({ cash }: { cash: string }) {
  return (
    <p class="big cash-in">
      {Array.from({ length: SPARKS }, (_, i) => {
        const a = (i / SPARKS) * 2 * Math.PI
        return (
          <i key={i} class="spark" aria-hidden="true" style={{ '--x': `${Math.round(Math.cos(a) * 130)}px`, '--y': `${Math.round(Math.sin(a) * 80)}px` }}>
            <PixelIcon sprite={COIN} scale={2} />
          </i>
        )
      })}
      <PixelIcon sprite={COIN} scale={4} />
      <span id="notice-cash">{cash}</span>
    </p>
  )
}

/** How a purchase or restore ended, over whatever it was started from. */
export function ShopNotice() {
  const { item: notice, leaving } = usePresence(shopNotice.value)
  if (!notice) return null
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`}>
      <div class="panel modal" role="alertdialog" aria-labelledby="notice-title" aria-describedby={notice.cash ? 'notice-cash notice-body' : 'notice-body'}>
        <h2 id="notice-title" class="panel-title">{notice.title}</h2>
        <div class="panel-body">
          {notice.cash ? <CashIn cash={notice.cash} /> : notice.ok && <p class="big"><PixelIcon sprite={CHECK} scale={6} /></p>}
          <p id="notice-body">{notice.body}</p>
          <div class="actions">
            <button class="btn buy" disabled={leaving} onClick={() => (shopNotice.value = null)}>
              <span class="btn-verb">{t('ok')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
