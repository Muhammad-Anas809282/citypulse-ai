import { delayMinutes, type CitySignal } from '@/domain/city'
import { distance, distanceToLine } from '@/domain/geo'
import type { RiskReading } from '@/domain/priority'
import type { Report } from '@/domain/types'
import { dangerIn } from './reportReading'

/** Words worth this many points together mean the most danger a report can describe. */
const MOST_DANGER = 4
const place = (title: string) => title.split(/,| and the /)[0]!

/** What the forecast says about the ground this report stands on. */
function outlookFor(report: Report, signals: CitySignal[]): { part: number; reason: string } | null {
  const found = signals.flatMap((s) => {
    if (s.kind === 'flood') {
      const rise = s.depthCm.soon - s.depthCm.now
      const near = s.reportIds.includes(report.id) || (['flooding', 'electricity'].includes(report.category) && distance(s.at, report.position) < 1200)
      return near && rise >= 4 ? [{ part: rise / 16, reason: `Water at ${place(s.title)} may rise from ${s.depthCm.now} to ${s.depthCm.soon} cm in 3 hours` }] : []
    }
    if (s.kind === 'traffic') {
      const [now, soon] = [delayMinutes(s, 'now'), delayMinutes(s, 'soon')]
      const near = s.reportIds.includes(report.id) || (['road', 'signal', 'safety'].includes(report.category) && distanceToLine(report.position, s.path) < 260)
      return near && soon >= 5 && soon > now ? [{ part: 0.3 + (soon - now) / 20, reason: `The queue on ${place(s.title)} may grow from ${now} to ${soon} minutes` }] : []
    }
    return []
  })
  return found.sort((a, b) => b.part - a.part)[0] ?? null
}

/** Simulated reading of one report. A real model would write the same shape once, when the report arrives. */
export function readRisk(report: Report, signals: CitySignal[]): RiskReading {
  const clues = dangerIn(`${report.title}. ${report.body}`)
  const outlook = outlookFor(report, signals)
  return {
    danger: Math.min(1, clues.reduce((n, c) => n + c.points, 0) / MOST_DANGER),
    dangerReasons: clues.map((c) => c.reason),
    outlook: Math.min(1, outlook?.part ?? 0),
    outlookReason: outlook?.reason ?? null,
  }
}
