import type { CommunityEvent } from '@/domain/types'
import type { PlatformSnapshot } from '../platform'
import type { CityDataSource } from '../source'
import { http } from './http'

/** B4. Live events from the server. */

/** What a live city can do beyond `CityDataSource`. The demo's city has none of it, so ask with `?.`. */
export interface LiveCity {
  /** Which report is open. Its comments and totals come only while it is. */
  watch?: (reportId: string | null) => void
  /** Connects again as whoever is signed in now, because the server gives each person their own news. */
  rejoin?: () => void
  /** Calls back when the line was down for a while. Whatever happened meanwhile was missed. */
  onReturn?: (listener: () => void) => () => void
  /** The platform as everyone may see it, with a citizen's own appeals. For whoever is not an administrator. */
  loadOpenPlatform?: (citizen: boolean) => Promise<PlatformSnapshot>
}

type Socket = Awaited<ReturnType<typeof connect>>
const listeners = new Set<(event: CommunityEvent) => void>()
const returns = new Set<() => void>()
/** Tells the app something this browser learned by itself, such as the answer to its own request. */
export const hear = (event: CommunityEvent) => listeners.forEach((listen) => listen(event))

let line: Promise<Socket> | null = null
let watched: string | null = null
/** True once it was connected, until someone else signs in. The first connection has missed nothing. */
let wasOpen = false
let retry: ReturnType<typeof setTimeout> | undefined
const PATIENCE = [2_000, 5_000, 15_000, 60_000]

/** Loaded only when somebody listens, and never by the demo, which does not reach this file. */
async function connect() {
  const { io } = await import('socket.io-client')
  let refused = 0
  const socket = io(import.meta.env.VITE_LIVE_URL, {
    path: '/live',
    transports: ['websocket', 'polling'],
    tryAllTransports: true,
    // Asked at every attempt: a ticket is good once. Without one the server says no, and we try later.
    auth: (give) => void http.post<{ ticket: string }>('/live/ticket').then(({ ticket }) => give({ ticket }), () => give({})),
  })
  /** The library comes back by itself after a lost connection, but not after the server has said no or hung up. */
  const later = () => {
    if (socket.active) return
    clearTimeout(retry)
    retry = setTimeout(() => listeners.size && socket.connect(), PATIENCE[Math.min(refused++, PATIENCE.length - 1)])
  }
  socket.on('connect', () => {
    refused = 0
    if (watched) socket.emit('watch', watched)
    if (wasOpen) returns.forEach((tell) => tell())
    wasOpen = true
  })
  socket.on('connect_error', later)
  socket.on('disconnect', (reason: string) => { if (reason !== 'io client disconnect') later() })
  socket.on('event', hear)
  return socket
}

/** Work with the open line, if there is one. */
const withLine = (work: (socket: Socket) => void) => void line?.then(work, () => undefined)

export const live: Pick<CityDataSource, 'subscribe'> & Required<Omit<LiveCity, 'loadOpenPlatform'>> = {
  subscribe: (listener) => {
    listeners.add(listener)
    // Without live news the site still works, so a line that cannot be opened is tried again by the next listener.
    line ??= connect()
    line.catch(() => { line = null })
    return () => {
      listeners.delete(listener)
      if (listeners.size) return
      clearTimeout(retry)
      withLine((socket) => socket.disconnect())
      line = null
      wasOpen = false
    }
  },
  watch: (reportId) => {
    if (reportId === watched) return
    const before = watched
    watched = reportId
    withLine((socket) => {
      if (before) socket.emit('leave', before)
      // Not connected yet: `connect` does it.
      if (reportId && socket.connected) socket.emit('watch', reportId)
    })
  },
  rejoin: () => withLine((socket) => {
    wasOpen = false
    socket.disconnect().connect()
  }),
  onReturn: (listener) => {
    returns.add(listener)
    return () => returns.delete(listener)
  },
}
