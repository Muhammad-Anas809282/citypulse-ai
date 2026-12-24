import type { Config } from '../core/config'
import type { Mail } from '../core/deps'

const PATIENCE = 10_000

/**
 * Sends codes by email, through Resend's HTTP API. Without a key, a developer's machine only says that a
 * message was made: never what was in it or whom it was for.
 */
export const createMail = ({ RESEND_API_KEY: key, MAIL_FROM: from }: Pick<Config, 'RESEND_API_KEY' | 'MAIL_FROM'>, { send = fetch, say = console.log }: { send?: typeof fetch; say?: (line: string) => void } = {}): Mail => ({
  send: async (to, subject, text) => {
    if (!key || !from) return say(JSON.stringify({ level: 'info', message: 'A code was made, but no mail service is set up. Use CODES=screen to see codes while developing.' }))
    const answer = await send('https://api.resend.com/emails', {
      method: 'POST',
      // Resend refuses requests that do not say what they come from.
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'User-Agent': 'citypulse-server' },
      body: JSON.stringify({ from, to: [to], subject, text }),
      signal: AbortSignal.timeout(PATIENCE),
    })
    // Their answer can repeat the address, so only its number is kept.
    if (!answer.ok) throw new Error(`The mail service answered ${answer.status}`)
  },
})
