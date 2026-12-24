import { commuteAlert } from '@/data/commuteAlerts'
import { routeService } from '@/data/routing/service'
import { alertDue, checkCommute, leaveInFor, type Commute, type CommuteCheck } from '@/domain/commute'
import type { RoadState } from '@/domain/routing'
import { roadsNow } from '@/store/roads'
import { useCity } from '@/store/city'
import { useCommunity } from '@/store/community'
import { useSession, viewerIdOf } from '@/store/session'
import { useTravel } from '@/store/travel'

/** Looks at saved commutes one by one, as things stand or as forecast for when they leave. */
export async function checkCommutes(commutes: Commute[], city: RoadState): Promise<CommuteCheck[]> {
  const now = Date.now()
  const plans = await Promise.all(commutes.map((c) => routeService.plan({ from: c.from, to: c.to, by: c.by, leaveIn: leaveInFor(c, now) }, city, { brief: true })))
  return plans.flatMap((plan, i) => checkCommute(commutes[i]!.id, plan) ?? [])
}

/**
 * Demo stand-in for a server job: in the half hour before a saved commute, checks the way and sends
 * one alert if something is wrong. Costs nothing until a commute is due.
 */
async function lookAhead() {
  const viewerId = viewerIdOf(useSession.getState())
  const { commutes, alertedAt, markAlerted, setChecks } = useTravel.getState()
  const now = Date.now()
  const due = commutes.filter((c) => c.ownerId === viewerId && alertDue(c, alertedAt[c.id], now))
  if (!due.length || useCommunity.getState().status !== 'ready') return
  await useCity.getState().load()
  const city = roadsNow()
  if (!city) return
  const checks = await checkCommutes(due, city)
  setChecks(checks)
  for (const check of checks) {
    const commute = due.find((c) => c.id === check.commuteId)!
    const notification = commuteAlert(commute, check, now)
    if (!notification) continue
    markAlerted(commute.id, now)
    useCommunity.getState().receive({ type: 'notification', notification })
  }
}

const EVERY = 60_000

/** Returns a function that stops watching. */
export function watchCommutes(): () => void {
  const look = () => void lookAhead().catch(() => undefined)
  const first = setTimeout(look, 4000)
  const timer = setInterval(look, EVERY)
  return () => {
    clearTimeout(first)
    clearInterval(timer)
  }
}
