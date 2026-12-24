import type { CitySignal } from '@/domain/city'
import { KARACHI_TIME, onClock } from '@/domain/clock'
import { cityPulse } from '@/domain/pulse'
import type { Report } from '@/domain/types'
import { isTaken, out } from '../../core/db'
import type { Deps } from '../../core/deps'
import { currentPlatform } from '../../core/platform'

/** The day in Karachi, as 2027-01-31. The seed names its days the same way. */
const karachiDay = (at: number) => new Intl.DateTimeFormat('en-CA', { timeZone: KARACHI_TIME }).format(at)

/**
 * Records the City Pulse Score of the day that has just ended, once. Only that day: a day the server slept
 * through stays missing, because a score worked out later would be made up.
 */
export async function dailyScore(deps: Deps): Promise<void> {
  const end = onClock(deps.now(), { hour: 0 }, KARACHI_TIME) - 1
  const _id = karachiDay(end)
  const days = deps.on('pulseDays')
  if (await days.countDocuments({ _id }, { limit: 1 })) return
  const [districts, reports, signals, notices, { rules }] = await Promise.all([
    deps.on('districts').find({}, { projection: { border: 0 } }).toArray(),
    deps.on('reports').find({ visibility: 'public', createdAt: { $lte: end } }, { projection: { position: 1, severity: 1, createdAt: 1, history: 1 } }).toArray(),
    deps.on('signals').find().toArray(),
    deps.on('roadNotices').find({ takenDownAt: null }).toArray(),
    currentPlatform(deps),
  ])
  if (!districts.length) return
  // Each report as it stood at the end of that day, not as it stands now. Readings keep no history.
  const then = reports.map((r) => {
    const history = r.history.filter((e) => e.at <= end)
    return { ...out(r), history, status: history.at(-1)?.status ?? 'submitted' } as Report
  })
  const pulse = cityPulse(then, [...signals, ...notices].map((s) => out(s) as CitySignal), districts.map(out), end, rules.targets)
  const scores = Object.fromEntries(Object.entries(pulse.districts).map(([id, p]) => [id, p.score])) as Record<keyof typeof pulse.districts, number>
  await days.updateOne({ _id }, { $setOnInsert: { at: end, scores } }, { upsert: true }).catch((error) => { if (!isTaken(error)) throw error })
}
