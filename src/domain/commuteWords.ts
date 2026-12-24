import { alertReason, formatMinutes, shortPlace, type Commute, type CommuteCheck, type TravelMode } from './commute'
import type { Message } from './messages'

/**
 * What a commute alert says, without anything a server cannot load. `src/data/commuteAlerts.ts` says the same
 * to the demo, but reaches its words through the icons of the website. A test holds the two together, until
 * that file calls this one.
 */

export const tooDeep: Record<TravelMode, string> = {
  car: 'too deep for a car',
  motorbike: 'too deep for a motorbike',
  rickshaw: 'too deep for a rickshaw',
  bus: 'too deep for a bus',
  walk: 'too deep to walk through',
}

/** The words for one commute at this moment, or null when there is nothing worth interrupting someone for. */
export function alertWords(commute: Pick<Commute, 'name' | 'by' | 'alerts'>, check: CommuteCheck): Message | null {
  const reason = alertReason(commute, check)
  if (!reason) return null
  const { usual, best, better, delay } = check
  const water = usual.hazards.filter((h) => h.kind === 'water').sort((a, b) => (b.depthCm ?? 0) - (a.depthCm ?? 0))[0]
  const cause = [...usual.hazards].sort((a, b) => b.adds - a.adds)[0]
  const report = usual.hazards.find((h) => h.kind === 'report' && h.level !== 'low')
  const instead = better ? ` Go by ${better.via[0] ?? 'another way'} instead, ${formatMinutes(better.minutes)}.` : ''
  switch (reason) {
    case 'blocked': return {
      title: `${commute.name}: your usual way is under water`,
      body: `About ${water?.depthCm} cm at ${shortPlace(water?.title ?? '')}, ${tooDeep[commute.by]}.${best.passable ? instead : ' We found no safe way round. Wait, or travel another way.'}`,
    }
    case 'water': return { title: `${commute.name}: water on your way`, body: `About ${water?.depthCm} cm at ${shortPlace(water?.title ?? '')}.${instead || ` Expect ${formatMinutes(usual.minutes)}.`}` }
    case 'delay': return { title: `${commute.name}: leave ${delay} minutes early`, body: `Your trip takes ${formatMinutes(usual.minutes)} today${cause ? `, because of ${shortPlace(cause.title)}` : ''}.${instead}` }
    case 'report': return { title: `${commute.name}: a problem on your way`, body: `“${report?.title}”.${instead || ` Your usual way still takes about ${formatMinutes(usual.minutes)}.`}` }
  }
}
