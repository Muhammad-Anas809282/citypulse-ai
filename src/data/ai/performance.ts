import { figuresOf, groupFigures, hoursText, returnReasons, type JobRecord, type Span } from '@/domain/performance'
import { disputeReasons } from '@/domain/report'

/** Something the model noticed in the figures. Each one can be checked on the same screen. */
export interface Finding {
  id: 'pace' | 'zone' | 'returns' | 'answers'
  title: string
  body: string
}

const percent = (n: number) => `${Math.round(n * 100)}%`

/** Simulated reading of a department's figures. Every sentence is worked out from the rows on screen. */
export function readPerformance(records: JobRecord[], span: Span, before: Span, zones: { id: string; name: string }[]): Finding[] {
  const [now, then] = [figuresOf(records, span), figuresOf(records, before)]
  const found: Finding[] = []
  if (now.fixHours && then.fixHours) {
    const change = (now.fixHours - then.fixHours) / then.fixHours
    if (Math.abs(change) >= 0.06) found.push({
      id: 'pace', title: change < 0 ? `Repairs are ${percent(-change)} quicker` : `Repairs are ${percent(change)} slower`,
      body: `A typical repair takes ${hoursText(now.fixHours)}, against ${hoursText(then.fixHours)} in the period before.`,
    })
  }
  const ranked = groupFigures(records, zones.map((z) => z.id), (r) => r.zoneId, span).filter((z) => z.fixed >= 8 && z.onTarget !== null).sort((a, b) => a.onTarget! - b.onTarget!)
  const [worst, best] = [ranked[0], ranked.at(-1)]
  if (worst && best && best.onTarget! - worst.onTarget! >= 0.12) {
    const name = (id: string) => zones.find((z) => z.id === id)?.name ?? id
    found.push({ id: 'zone', title: `${name(worst.key)} needs help`, body: `Only ${percent(worst.onTarget!)} of its repairs meet the target. ${name(best.key)} manages ${percent(best.onTarget!)}, so it may have a crew to lend.` })
  }
  const [reason] = returnReasons(records, span, disputeReasons)
  if (reason && now.returned >= 5) {
    const what = { [disputeReasons[0]]: 'Look at the photos before accepting a job as done.', [disputeReasons[1]]: 'The cause may not be getting fixed, only what people see.', [disputeReasons[2]]: 'Crews may be leaving before the whole job is finished.' }[reason.reason]
    found.push({ id: 'returns', title: `${reason.count} of ${now.returned} returns say the same thing`, body: `“${reason.reason}”. ${what}` })
  }
  if (now.agreed !== null && then.agreed !== null && now.agreed - then.agreed >= 0.03) found.push({ id: 'answers', title: 'More citizens agree with the repairs', body: `${percent(now.agreed)} said yes, up from ${percent(then.agreed)}.` })
  return found.slice(0, 3)
}
