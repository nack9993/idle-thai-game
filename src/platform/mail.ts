const MAIL_URL = 'https://rimtang-4b823.web.app/mail.json'
const TIMEOUT_MS = 5000

/** The live mail file; `npm run dev` reads site/mail.json instead, to preview letters before sending them. */
export async function fetchMail(): Promise<string> {
  if (import.meta.env.DEV) {
    const { mails } = (await import('../../site/mail.json')).default
    // Letters dated in the future show at once, as if sent today.
    const now = new Date().toISOString()
    return JSON.stringify({ v: 1, mails: mails.map((m) => (Date.parse(m.from) > Date.now() ? { ...m, from: now } : m)) })
  }
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(MAIL_URL, { signal: abort.signal, credentials: 'omit' })
    if (!res.ok) throw new Error(`mail ${res.status}`)
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}
