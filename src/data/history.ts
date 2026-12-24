import type { Zone } from '@/domain/city'
import type { Officer } from '@/domain/operations'
import type { JobRecord } from '@/domain/performance'
import { disputeReasons, targetHours } from '@/domain/report'
import type { CategoryId, FirstDepartmentId, Severity } from '@/domain/types'
import { seeded } from '@/lib/random'

/**
 * Twelve invented weeks of work, so the performance screens have a past to compare with.
 * Every figure on those screens is counted from these rows and from the live reports, never typed in.
 */

const HOUR = 3_600_000
const DAY = 24 * HOUR
export const HISTORY_DAYS = 84

interface Pace {
  /** Reports on an ordinary day. */
  daily: number
  /** Median share of the target a repair takes, twelve weeks ago and now. */
  speed: [number, number]
  /** Share of citizens who agree with the fix, then and now. */
  agree: [number, number]
  /** The zone that struggles, and how much slower it is. */
  slow: [zoneId: string, times: number]
  mix: [CategoryId, number][]
  /** Extra reports when it rains. */
  rain: number
}

const pace: Record<FirstDepartmentId, Pace> = {
  kwsc: { daily: 9, speed: [0.86, 0.6], agree: [0.79, 0.88], slow: ['kwsc-central', 1.55], mix: [['flooding', 0.55], ['water', 0.45]], rain: 1.7 },
  kmc: { daily: 7, speed: [0.95, 0.72], agree: [0.82, 0.87], slow: ['kmc-north', 1.4], mix: [['road', 0.6], ['streetlight', 0.4]], rain: 1.35 },
  sswmb: { daily: 10, speed: [0.7, 0.52], agree: [0.76, 0.85], slow: ['sswmb-3', 1.35], mix: [['waste', 1]], rain: 1.1 },
  ke: { daily: 6, speed: [0.58, 0.47], agree: [0.88, 0.92], slow: ['ke-2', 1.45], mix: [['electricity', 1]], rain: 1.5 },
  traffic: { daily: 3, speed: [0.55, 0.42], agree: [0.9, 0.93], slow: ['traffic-malir', 1.5], mix: [['signal', 1]], rain: 1.2 },
  commissioner: { daily: 2, speed: [0.9, 0.78], agree: [0.84, 0.86], slow: ['dc-malir', 1.4], mix: [['safety', 1]], rain: 1.2 },
}
const levels: [Severity, number][] = [['low', 0.3], ['moderate', 0.42], ['high', 0.22], ['critical', 0.06]]
/** How often each reason is given when work goes back. */
const reasons: [(typeof disputeReasons)[number], number][] = [[disputeReasons[0], 0.32], [disputeReasons[1], 0.43], [disputeReasons[2], 0.25]]

const draw = <T,>(options: [T, number][], roll: number): T => {
  let left = roll
  for (const [value, weight] of options) if ((left -= weight) < 0) return value
  return options.at(-1)![0]
}

export function seedHistory(zones: Zone[], officers: Officer[], now: number): JobRecord[] {
  const rows: JobRecord[] = []
  for (const [d, departmentId] of (Object.keys(pace) as FirstDepartmentId[]).entries()) {
    const random = seeded(611 + d * 37)
    /** Close to 1, sometimes much more, never negative. The way repair times really spread. */
    const spread = () => Math.exp((random.next() + random.next() + random.next() - 1.5) * 1.15)
    const { daily, speed, agree, slow, mix, rain } = pace[departmentId]
    const own = zones.filter((z) => z.departmentId === departmentId)
    for (let back = HISTORY_DAYS; back >= 1; back--) {
      const age = back / HISTORY_DAYS
      const at = ([then, today]: [number, number]) => then * age + today * (1 - age)
      const sunday = new Date(now - back * DAY).getDay() === 0
      const wet = back <= 3 || (back >= 38 && back <= 42)
      const count = Math.round(daily * (sunday ? 0.65 : 1) * (wet ? rain : 1) * random.range(0.75, 1.25))
      for (let i = 0; i < count; i++) {
        const receivedAt = now - back * DAY + Math.round(random.next() * 20 * HOUR)
        const zone = random.pick(own)
        const category = draw(mix, random.next())
        const severity = draw(levels, random.next())
        const crew = officers.filter((o) => o.departmentId === departmentId && o.skills.includes(category))
        const near = crew.filter((o) => o.zoneId === zone.id)
        const target = targetHours[severity] * HOUR
        const slower = zone.id === slow[0] ? slow[1] : 1
        const took = Math.round(target * at(speed) * slower * spread())
        const fixedAt = receivedAt + took
        const acceptedAt = receivedAt + Math.min(took, Math.round(target * 0.09 * slower * spread()))
        // A job from the past days may not be finished yet. It still counts as one that came in.
        const [accepted, fixed] = [acceptedAt < now, fixedAt < now]
        const answeredAt = fixedAt + Math.round(random.range(0.5, 30) * HOUR)
        const answered = random.next() < 0.8 && answeredAt < now
        const agreed = random.next() < at(agree) - (slower > 1 ? 0.06 : 0)
        const id = `past-${departmentId}-${rows.length}`
        rows.push({
          id, departmentId, zoneId: zone.id, districtId: random.pick(zone.districts), officerId: random.pick(near.length && random.next() < 0.85 ? near : crew).id, category, severity,
          receivedAt, acceptedAt: accepted ? acceptedAt : null, fixedAt: fixed ? fixedAt : null, answeredAt: answered ? answeredAt : null, agreed: answered ? agreed : null, reason: answered && !agreed ? draw(reasons, random.next()) : undefined,
        })
      }
    }
  }
  return rows
}
