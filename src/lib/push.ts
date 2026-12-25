import { http } from '@/data/live/http'

/**
 * Alerts that arrive while the site is closed. Only the live build has a server to send them, so in the demo
 * nothing here does anything. Call `turnOnPush` from a press: a browser asked out of the blue says no.
 */

export const canPush = () => import.meta.env.VITE_DATA_MODE === 'live' && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator

/** `refused`: the person or the browser said no. `unavailable`: this browser or this server cannot push. */
export type PushResult = 'on' | 'refused' | 'unavailable'

export type PushState = 'on' | 'off' | 'blocked' | 'unavailable'

/** How it is now. Asks the person nothing. */
export async function pushState(): Promise<PushState> {
  if (!canPush() || !(await http.get<{ key: string | null }>('/push/key')).key) return 'unavailable'
  if (Notification.permission === 'denied') return 'blocked'
  const registration = await navigator.serviceWorker.getRegistration()
  return (await registration?.pushManager.getSubscription()) ? 'on' : 'off'
}

export async function turnOnPush(): Promise<PushResult> {
  if (!canPush()) return 'unavailable'
  // Asked before anything else, while the press still counts.
  if (await Notification.requestPermission() !== 'granted') return 'refused'
  const { key } = await http.get<{ key: string | null }>('/push/key')
  if (!key) return 'unavailable'
  await navigator.serviceWorker.register('/sw.js')
  const { pushManager } = await navigator.serviceWorker.ready
  const options = { userVisibleOnly: true, applicationServerKey: key }
  const subscription = await pushManager.subscribe(options).catch(async () => {
    // One made with an older key of the server is in the way.
    await (await pushManager.getSubscription())?.unsubscribe()
    return pushManager.subscribe(options)
  })
  const { endpoint, keys } = subscription.toJSON()
  await http.post('/me/push', { endpoint, keys })
  return 'on'
}

/** Also call this on signing out, so the next person at this browser gets none of these alerts. */
export async function turnOffPush(): Promise<void> {
  if (!canPush()) return
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  if (!subscription) return
  const { endpoint } = subscription
  // The browser first: that stops the alerts even if the server cannot be told.
  await subscription.unsubscribe()
  // `http.delete` carries no body, and the address is too private to put in the path.
  await fetch('/api/v1/me/push', { method: 'DELETE', credentials: 'same-origin', headers: { 'X-CityPulse': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint }) })
}
