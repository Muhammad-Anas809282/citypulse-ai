import { sendNotification } from 'web-push'
import { ALERT_LEAD } from '@/domain/commute'
import type { Message } from '@/domain/messages'
import type { Config } from '../../core/config'
import type { Deps } from '../../core/deps'
import { failed } from './lease'

/** How many browsers one person may be reached on. */
export const MOST_DEVICES = 5

/**
 * The push services of the browsers people use. The server calls whatever address it is given here, so it
 * takes no other: a name we do not know could point anywhere, also into our own network.
 */
const services = ['fcm.googleapis.com', '.push.services.mozilla.com', '.notify.windows.com', '.push.apple.com']

/** The address as it will be called, or null when it is not one of a known push service. */
export function pushAddress(endpoint: string): string | null {
  if (!URL.canParse(endpoint)) return null
  const { protocol, hostname, port, username, password, href } = new URL(endpoint)
  const known = services.some((s) => (s.startsWith('.') ? hostname.endsWith(s) : hostname === s))
  return known && protocol === 'https:' && !port && !username && !password ? href : null
}

/** The keys that sign a push, or null when push is not set up. Services want to know whom to write to. */
export function vapidOf({ VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, SITE_ORIGINS }: Config) {
  const subject = VAPID_SUBJECT ?? SITE_ORIGINS.find((o) => o.startsWith('https:'))
  return VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && subject ? { subject, publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY } : null
}

/** `url` is the screen that opens when it is pressed. A newer message with the same `tag` replaces the older one. */
export type Push = Message & { url?: string; tag?: string }

/** Sends one message to every browser of a citizen. Never throws: the notification is already in their list. */
export async function pushTo(deps: Deps, citizenId: string, { title, body, url, tag }: Push): Promise<void> {
  try {
    const vapidDetails = vapidOf(deps.config)
    if (!vapidDetails) return
    const table = deps.on('pushSubscriptions')
    const mine = await table.find({ citizenId }).sort({ at: -1 }).limit(MOST_DEVICES).toArray()
    const payload = JSON.stringify({ title, body, url, tag })
    await Promise.all(mine.map(async ({ _id, endpoint, keys }) => {
      if (!pushAddress(endpoint)) return
      try {
        // Kept no longer than the alert is of use: a commute warning after the trip helps nobody.
        await sendNotification({ endpoint, keys }, payload, { vapidDetails, TTL: ALERT_LEAD / 1000, urgency: 'high', timeout: 8000 })
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) await table.deleteOne({ _id })
        // The address is a secret of that browser, so only the answer is written down.
        else deps.log({ level: 'warn', job: 'push', status: status ?? 'no answer' })
      }
    }))
  } catch (error) {
    failed(deps, 'push', error)
  }
}
