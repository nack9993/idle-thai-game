import { useEffect, useState } from 'preact/hooks'
import { feedback } from '../app/feedback'
import { TUTORIAL_DONE } from '../app/tutorial'
import { CHECK, COIN, ICON } from '../art/pixels'
import { claimStatus, giftCash, isRead, type Mail } from '../core/mail'
import { track } from '../platform/analytics'
import { formatCash } from './format'
import { getLang, t } from './i18n'
import { usePresence } from './motion'
import { PixelIcon } from './PixelIcon'
import { controller, mailbox, mailOpen, tutorialStep, version } from './store'

/** Opens the mailbox; glows while something is unread or can be claimed. Hidden during the tutorial. */
export function MailButton() {
  void version.value
  if (tutorialStep.value < TUTORIAL_DONE) return null
  const waiting = mailbox.waiting()
  return (
    <button
      class={`street-btn mail-btn${waiting ? ' lit' : ''}`}
      aria-haspopup="dialog"
      aria-label={waiting ? `${t('mail')} (${t('mailNew')})` : t('mail')}
      onClick={() => {
        feedback.emit('open')
        mailOpen.value = true
        void mailbox.refresh()
      }}
    >
      <span class="slot-label">{t('mail')}</span>
    </button>
  )
}

function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString(getLang() === 'th' ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short' })
}

function Meta({ mail }: { mail: Mail }) {
  return (
    <span class="mail-meta">
      <span class={`mail-kind ${mail.kind}`}>{t(mail.kind === 'event' ? 'mailEvent' : 'mailUpdate')}</span>
      {shortDate(mail.from)}
      {mail.until !== null && ` · ${t('mailUntil')} ${shortDate(mail.until)}`}
    </span>
  )
}

function MailList({ mails, onOpen }: { mails: Mail[]; onOpen: (m: Mail) => void }) {
  const s = controller().state
  if (mails.length === 0) {
    return (
      <div class="mail-empty">
        <PixelIcon sprite={ICON.mailOpen} scale={6} />
        <span>{t('mailEmpty')}</span>
      </div>
    )
  }
  return (
    <ul class="list">
      {mails.map((m) => {
        const read = isRead(s, m)
        const claimed = claimStatus(s, m) === 'claimed'
        return (
          <li key={m.id}>
            <button class={`mail-row${read ? ' read' : ''}`} onClick={() => onOpen(m)}>
              <span class="slot">
                <PixelIcon sprite={read ? ICON.mailOpen : ICON.mail} scale={3} />
                {!read && <i class="mail-dot" role="img" aria-label={t('mailNew')} />}
              </span>
              <span class="info">
                <b>{m.title[getLang()]}</b>
                <Meta mail={m} />
              </span>
              {m.gifts.length > 0 && (
                <span class="mail-has" role="img" aria-label={t(claimed ? 'mailClaimed' : 'mailGift')}>
                  <PixelIcon sprite={claimed ? CHECK : ICON.gift} scale={claimed ? 4 : 3} />
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Letter({ mail }: { mail: Mail }) {
  const s = controller().state
  const status = claimStatus(s, mail)
  const hours = mail.gifts.reduce((n, g) => n + (g.type === 'cash' ? g.hours : 0), 0)
  const claim = () => {
    if (!mailbox.claim(mail)) return
    feedback.emit('coins')
    track('mail_claim', { mail: mail.id })
  }
  return (
    <article class="mail-letter">
      <h3>{mail.title[getLang()]}</h3>
      <Meta mail={mail} />
      <p class="mail-text">{mail.body[getLang()]}</p>
      {status !== 'none' && (
        <div class={`mail-gift${status === 'claimed' ? ' done' : ''}`}>
          <span class="slot"><PixelIcon sprite={status === 'update' ? ICON.gift : COIN} scale={3} /></span>
          <div class="info">
            {/* Once claimed the amount would keep changing with income, so only the hours stay. */}
            {(status === 'ready' || status === 'zero') && <b>+{formatCash(giftCash(s, mail))}</b>}
            <small>{status === 'update' ? t('mailGiftNew') : t('mailGiftHours').replace('{n}', String(hours))}</small>
          </div>
          <button class="btn buy" disabled={status !== 'ready'} onClick={claim}>
            <span class="btn-verb">{t(status === 'claimed' ? 'mailClaimed' : 'mailClaim')}</span>
          </button>
        </div>
      )}
      {(status === 'zero' || status === 'update') && <p class="mail-note">{t(status === 'zero' ? 'mailZero' : 'mailOld')}</p>}
    </article>
  )
}

/** News and gifts from the team: a list, and the letter opened from it in the same box. */
export function Mailbox() {
  void version.value
  const { item: open, leaving } = usePresence(mailOpen.value || null)
  const [reading, setReading] = useState<string | null>(null)
  // Every visit starts at the list.
  useEffect(() => {
    if (!open) setReading(null)
  }, [open])
  if (!open) return null
  const mails = mailbox.mails()
  // A letter that expires while open falls back to the list.
  const letter = mails.find((m) => m.id === reading)
  const close = () => {
    if (leaving) return
    feedback.emit('close')
    mailOpen.value = false
  }
  return (
    <div class={`modal-backdrop${leaving ? ' leaving' : ''}`} onClick={(e) => e.target === e.currentTarget && close()}>
      <section class="panel gift-shop mailbox" role="dialog" aria-labelledby="mail-title">
        <h2 id="mail-title" class="panel-title">
          {letter ? (
            <button class="mail-back" aria-label={t('mailBack')} onClick={() => {
              feedback.emit('close')
              setReading(null)
            }}>
              <PixelIcon sprite={ICON.back} scale={2} />
            </button>
          ) : (
            <PixelIcon sprite={ICON.mail} scale={2} />
          )}
          {t('mail')}
          <button class="close" aria-label={t('close')} onClick={close}>
            <PixelIcon sprite={ICON.close} scale={2} />
          </button>
        </h2>
        <div class="airmail" aria-hidden="true" />
        <div key={letter?.id ?? 'list'} class="panel-body scroll">
          {letter ? (
            <Letter mail={letter} />
          ) : (
            <MailList mails={mails} onOpen={(m) => {
              feedback.emit('open')
              mailbox.read(m)
              setReading(m.id)
              track('mail_open', { mail: m.id })
            }} />
          )}
        </div>
      </section>
    </div>
  )
}
