import { create } from 'zustand'
import { whoIsHere } from '@/data/auth'
import type { LiveCity } from '@/data/live/socket'
import { cityData } from '@/data/source'
import type { CommunityEvent } from '@/domain/types'
import { turnOffPush } from '@/lib/push'
import { useCity } from './city'
import { useCommunity } from './community'
import { useDirectory } from './directory'
import { here, whenLost } from './keep'
import { useNotices } from './notices'
import { useOperations } from './operations'
import { usePlatform } from './platform'
import { useSession } from './session'
import { toast } from './toast'
import { useTravel } from './travel'
import { useTrip } from './trip'

/**
 * What only a live build does: ask the server who is here, follow its news, and load everything again
 * when the person changes or the line was down. The demo never reaches this file.
 */

const line = cityData as LiveCity

/** Whether the server has said who is here. Until then, no guarded screen can decide anything. */
export const useArrival = create<{ status: 'asking' | 'known' | 'error' }>()(() => ({ status: 'asking' }))

type Session = ReturnType<typeof useSession.getState>
/** The one person at this browser, whatever their role. */
const personOf = ({ role, accountId, officialId, adminId }: Session) => (role === 'citizen' ? accountId : role === 'official' ? officialId : adminId)

/** Takes everything private off this screen at once, before anyone has asked the server for anything. */
function forget() {
  useCommunity.setState({ status: 'loading', engagement: {}, notifications: [], comments: [], citizens: [], reports: [] })
  usePlatform.setState({ flags: [], appeals: [], requests: [], audit: [], runs: [], runsLoaded: false })
  useOperations.setState({ officers: [], orders: {}, history: [], pastLoaded: false, seen: {}, status: 'idle' })
  useTravel.setState({ commutes: [], journeys: [], recents: [], active: null, alertedAt: {}, checks: {}, status: 'idle' })
  useNotices.getState().clear()
  useTrip.getState().clear()
}

/** Everything, as the person who is signed in now may see it. `quietly` leaves the screens as they are until it is here. */
async function loadAll(quietly: boolean) {
  const { reload, refresh } = useCommunity.getState()
  const { role } = useSession.getState()
  here.as = personOf(useSession.getState()) ? role : 'guest'
  // Journeys are a citizen's. For anyone else there is nothing to ask.
  if (here.as !== 'citizen') useTravel.setState({ commutes: [], journeys: [], status: 'ready' })
  await Promise.all([
    usePlatform.getState().reload(),
    useDirectory.getState().refresh(),
    here.as === 'citizen' && useTravel.getState().reload(),
    useCity.getState().refresh(),
    quietly ? refresh() : reload(),
  ])
  // Only a desk or an office has any.
  if (here.as === 'official' || here.as === 'admin') await useOperations.getState().reload()
}

let asking = 0
/** Set while the session store is given what the server said, so that is not taken for somebody signing in or out. */
let told = false

/** Asks the server who this is, and shows what that person may see. `ended`: the session just did, so the line is still somebody else's. */
export async function arrive({ ended = false } = {}): Promise<void> {
  const turn = ++asking
  const before = personOf(useSession.getState())
  const first = useArrival.getState().status !== 'known'
  if (first) useArrival.setState({ status: 'asking' })
  try {
    const answer = await whoIsHere()
    if (turn !== asking) return
    const { role, accountId, officialId, adminId, staffSince } = answer
    told = true
    useSession.setState({ role, accountId, officialId, adminId, staffSince, ...(personOf(answer as Session) && { guest: false }) })
    told = false
    const now = personOf(useSession.getState())
    useArrival.setState({ status: 'known' })
    if (before && !now) toast.info('You are signed out', 'Your session has ended. Sign in again to go on.')
    if (before !== now) forget()
    if (ended || (!first && before !== now)) line.rejoin?.()
    await loadAll(!first && before === now)
  } catch {
    told = false
    if (first && turn === asking) useArrival.setState({ status: 'error' })
  }
}

function receive(event: CommunityEvent) {
  if (event.type === 'access-ended') return void arrive({ ended: true })
  if (event.type !== 'changed') return
  if (event.what === 'platform') void usePlatform.getState().reload()
  if (event.what === 'directory') void useDirectory.getState().refresh()
  if (event.what === 'city') void useCity.getState().refresh()
}

/** A little longer than any request waits. */
const SILENCE = 20_000
/** Somebody signed in or out on this screen. */
function changed(now: Session, before: Session) {
  if (told || personOf(now) === personOf(before)) return
  forget()
  // Leaving is finished when the server says so. Asked sooner, it would still answer for the person who left.
  if (!personOf(now)) {
    void turnOffPush().catch(() => undefined)
    return void setTimeout(() => {
      // It never answered. The message about that is on screen, and so is a way to try again.
      if (!personOf(useSession.getState()) && useCommunity.getState().status === 'loading') useCommunity.setState({ status: 'error' })
    }, SILENCE)
  }
  asking++
  useArrival.setState({ status: 'known' })
  line.rejoin?.()
  void loadAll(false)
}

/** Starts everything a live build needs. Returns a function that stops it. */
export function startLive(): () => void {
  whenLost.run = () => { if (personOf(useSession.getState())) void arrive({ ended: true }) }
  // Loading waits for the listeners, so nothing falls between the two.
  const stops = [
    cityData.subscribe(useCommunity.getState().receive), cityData.subscribe(useOperations.getState().receive), cityData.subscribe(usePlatform.getState().receive), cityData.subscribe(receive),
    useSession.subscribe(changed),
    line.onReturn?.(() => void arrive()),
  ]
  void arrive()
  return () => {
    whenLost.run = () => undefined
    stops.forEach((stop) => stop?.())
  }
}
