import { modeText } from '@/config/travel'
import { alertReason, formatMinutes, type AlertReason, type Commute, type CommuteCheck } from '@/domain/commute'
import type { AppNotification } from '@/domain/types'
import { shortPlace } from './ai/routeAnalyst'

/** What a commute alert says. A server would send these; the mock writes them in the browser. */

function wording(commute: Commute, { usual, best, better, delay }: CommuteCheck, reason: AlertReason): { title: string; body: string } {
  const water = usual.hazards.filter((h) => h.kind === 'water').sort((a, b) => (b.depthCm ?? 0) - (a.depthCm ?? 0))[0]
  const cause = [...usual.hazards].sort((a, b) => b.adds - a.adds)[0]
  const report = usual.hazards.find((h) => h.kind === 'report' && h.level !== 'low')
  const instead = better ? ` Go by ${better.via[0] ?? 'another way'} instead, ${formatMinutes(better.minutes)}.` : ''
  switch (reason) {
    case 'blocked': return {
      title: `${commute.name}: your usual way is under water`,
      body: `About ${water?.depthCm} cm at ${shortPlace(water?.title ?? '')}, ${modeText[commute.by].tooDeep}.${best.passable ? instead : ' We found no safe way round. Wait, or travel another way.'}`,
    }
    case 'water': return { title: `${commute.name}: water on your way`, body: `About ${water?.depthCm} cm at ${shortPlace(water?.title ?? '')}.${instead || ` Expect ${formatMinutes(usual.minutes)}.`}` }
    case 'delay': return { title: `${commute.name}: leave ${delay} minutes early`, body: `Your trip takes ${formatMinutes(usual.minutes)} today${cause ? `, because of ${shortPlace(cause.title)}` : ''}.${instead}` }
    case 'report': return { title: `${commute.name}: a problem on your way`, body: `“${report?.title}”.${instead || ` Your usual way still takes about ${formatMinutes(usual.minutes)}.`}` }
  }
}

/** The alert for one commute at this moment, or null when there is nothing worth interrupting someone for. */
export function commuteAlert(commute: Commute, check: CommuteCheck, now: number): AppNotification | null {
  const reason = alertReason(commute, check)
  if (!reason) return null
  return { id: `commute-${commute.id}-${now}`, recipientId: commute.ownerId, kind: 'commute', ...wording(commute, check, reason), commuteId: commute.id, createdAt: now, read: false }
}
