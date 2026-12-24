import { activeSignals, type CitySignal } from '@/domain/city'
import { KARACHI_TIME } from '@/domain/clock'
import { ALERT_LEAD, alertDue, checkCommute, leaveInFor, nextDeparture } from '@/domain/commute'
import { alertWords } from '@/domain/commuteWords'
import { isHeld, isOpen } from '@/domain/community'
import { statusOrder } from '@/domain/report'
import type { Planner, RoadState } from '@/domain/routing'
import { isSuspended } from '@/domain/platform'
import { out } from '../../core/db'
import type { Deps } from '../../core/deps'
import type { CommuteDoc } from '../../core/docs'
import { tell } from '../../core/notify'
import { currentPlatform, travelRules } from '../../core/platform'
import { failed } from './lease'
import { pushTo } from './push'

/**
 * In the half hour before a saved commute, checks the way and sends one alert if something is wrong. It asks
 * the same planner and the same rules as the website, on the clock of Karachi.
 */

/** While the half hour lasts and the way is clear, it is looked at again: water can rise in the meantime. */
const RECHECK = 5 * 60_000
/** The most one run takes on. The rest are still due a minute later. */
const BATCH = 500

let planner: Promise<Planner> | null = null
/** The road network takes memory, so it is opened once, and only when somebody is about to set off. */
function openPlanner(): Promise<Planner> {
  return (planner ??= (async () => {
    const [{ createPlanner }, { openLines }, { openRoads }, { busLines }] = await Promise.all([import('@/domain/routing'), import('@/domain/transit'), import('@/data/routing/network'), import('@/data/routing/lines')])
    const network = openRoads()
    return createPlanner(network, openLines(network, busLines))
  })().catch((error) => { planner = null; throw error }))
}
export const roadsOpened = () => planner !== null

/** What a journey needs to know about the city now: readings and road notices that are still up, and open public reports. */
async function roadsNow(deps: Deps): Promise<RoadState> {
  const [signals, notices, reports] = await Promise.all([
    deps.on('signals').find().toArray(),
    deps.on('roadNotices').find({ takenDownAt: null }).toArray(),
    // Held ones too: a reading that hangs on one stays up, although the report itself is not used.
    deps.on('reports').find({ status: { $in: statusOrder.filter((status) => isOpen({ status })) } }, { projection: { title: 1, category: 1, severity: 1, status: 1, position: 1, triage: 1, visibility: 1 } }).toArray(),
  ])
  const all = reports.map(out)
  return {
    signals: activeSignals([...signals, ...notices].map((s) => out(s) as CitySignal), all).filter((s) => s.kind === 'flood' || s.kind === 'traffic' || s.kind === 'road'),
    reports: all.filter((r) => r.visibility === 'public' && !isHeld(r)).map(({ id, title, category, severity, status, position }) => ({ id, title, category, severity, status, position })),
  }
}

let last = { said: '', roads: { signals: [], reports: [] } as RoadState }

/** The planner with today's city in it. Read once for all commutes of one run. */
async function openCity(deps: Deps): Promise<Planner> {
  const [plans, { rules }, roads] = await Promise.all([openPlanner(), currentPlatform(deps), roadsNow(deps)])
  // Laying readings over the roads is slow. The planner remembers it for as long as they are the same objects.
  const said = JSON.stringify(roads)
  if (said !== last.said) last = { said, roads }
  // Never `applyRules`: the limits in force go to this planner alone.
  plans.setCity(last.roads, travelRules(rules))
  return plans
}

async function lookAhead(deps: Deps, commute: CommuteDoc, city: () => Promise<Planner>): Promise<void> {
  const now = deps.now()
  const table = deps.on('commutes')
  // Only the commute as it was read is written to. One that was edited meanwhile is looked at afresh.
  const asRead = { _id: commute._id, lastAlertAt: commute.lastAlertAt ?? null, nextDueAt: commute.nextDueAt ?? null, leaveAt: commute.leaveAt, days: commute.days }
  const dueAt = (nextDueAt: number) => table.updateOne(asRead, { $set: { nextDueAt } })

  const next = nextDeparture(commute, now, KARACHI_TIME)
  if (next === null) return void await dueAt(now + 86_400_000)
  /** When the half hour before the departure after this one begins. */
  const after = (nextDeparture(commute, next, KARACHI_TIME) ?? next + 86_400_000) - ALERT_LEAD
  if (!alertDue(commute, commute.lastAlertAt ?? undefined, now, KARACHI_TIME)) return void await dueAt(next - now > ALERT_LEAD ? next - ALERT_LEAD : after)

  const citizen = await deps.on('citizens').findOne({ _id: commute.ownerId }, { projection: { suspension: 1 } })
  if (!citizen || isSuspended(citizen, now)) return void await dueAt(after)

  const plans = await city()
  const plan = plans.plan({ from: commute.from, to: commute.to, by: commute.by, leaveIn: leaveInFor(commute, now, KARACHI_TIME) }, now, { brief: true })
  const check = checkCommute(commute._id, plan)
  const alert = check && alertWords(commute, check)
  if (!alert) return void await dueAt(now + RECHECK < next ? now + RECHECK : after)

  // Marked as sent in the same transaction as the notification, so a crash or a second server cannot send two.
  // The push goes out afterwards: at worst it is lost, never repeated.
  await deps.together(async (session, later) => {
    const mine = await table.updateOne(asRead, { $set: { lastAlertAt: now, nextDueAt: after } }, { session })
    if (!mine.modifiedCount) return
    const told = await tell(deps, session, later, [commute.ownerId], 'commute', alert, { commuteId: commute._id })
    for (const id of told) later(() => pushTo(deps, id, { title: alert.title, body: alert.body, url: '/citizen/commute', tag: `commute-${commute._id}` }))
  })
}

export async function commuteAlerts(deps: Deps): Promise<void> {
  // A commute that was just saved has no time yet, so it is worked out here.
  const due = await deps.on('commutes').find({ $or: [{ nextDueAt: null }, { nextDueAt: { $lte: deps.now() } }] }).sort({ nextDueAt: 1 }).limit(BATCH).toArray()
  let city: Promise<Planner> | null = null
  for (const commute of due) {
    try {
      await lookAhead(deps, commute, () => (city ??= openCity(deps)))
    } catch (error) {
      failed(deps, 'commutes', error)
    }
    // Planning holds the one thread. Requests are answered between two commutes.
    await new Promise((done) => setImmediate(done))
  }
}
