import { betterTime, delayOf, formatMinutes, shortPlace, travelModes, worryOf, type ModeRules, type RouteHazard, type RouteOption, type RouteReading, type RouteTip, type TravelMode, type TripPlan } from '@/domain/commute'

/**
 * The rules behind the route advice, apart from the screens: the names of the travel methods live beside their
 * icons, which a server cannot load, so whoever asks brings the names and the water limits.
 */
export type Words = Record<TravelMode, { label: string; by: string; tooDeep: string }>
export type Limits = Record<TravelMode, ModeRules>

/** "Nagan Chowrangi", not "Nagan Chowrangi and the flyover ramp" or "Korangi Road, both sides". */
const via = (r: RouteOption) => r.via[0] ?? 'the short way'
const worst = (hazards: RouteHazard[]) => [...hazards].sort((a, b) => Number(b.blocks) - Number(a.blocks) || b.adds - a.adds)[0]
/** Water worth slowing down for, in the order someone meets it. */
const wet = (r: RouteOption) => r.hazards.filter((h) => h.kind === 'water' && h.level !== 'low')

function summary({ routes, trip, usualMinutes }: TripPlan, modeText: Words, modeRules: Limits): Pick<RouteReading, 'title' | 'body'> {
  const [best] = routes
  const by = modeText[trip.by].by
  if (!best) return { title: 'No bus line links these places', body: 'No demo line stops close enough to both ends. Try another way of travelling.' }
  const later = trip.leaveIn > 0 ? ` in ${trip.leaveIn} ${trip.leaveIn === 1 ? 'hour' : 'hours'}` : ' right now'
  if (!best.passable) {
    const h = worst(best.hazards.filter((x) => x.blocks))!
    return {
      title: trip.by === 'walk' ? `Do not walk this${later}` : `No safe way ${by}${later}`,
      body: `Every way we found goes through water at ${shortPlace(h.title)}, about ${h.depthCm} cm deep. More than ${modeRules[trip.by].wadeCm} cm is ${modeText[trip.by].tooDeep}.`,
    }
  }
  const usual = routes.find((r) => r.tags.includes('usual'))
  if (usual && usual.id !== best.id) {
    if (!usual.passable) {
      const h = worst(usual.hazards.filter((x) => x.blocks))!
      const more = delayOf(best, usualMinutes)
      // Another road can cross the same flood where it is shallower. That is not the same as avoiding it.
      const edge = best.hazards.find((o) => o.id === h.id)
      return { title: `Go by ${via(best)}`, body: `The usual way is under about ${h.depthCm} cm of water at ${shortPlace(h.title)}. This way ${edge ? `crosses where it is shallower, about ${edge.depthCm} cm,` : 'avoids it'} and takes ${formatMinutes(best.minutes)}${more >= 3 ? `, ${more} more than a normal day` : ''}.` }
    }
    const saved = Math.round(usual.minutes - best.minutes)
    const avoided = worst(usual.hazards.filter((h) => !best.hazards.some((o) => o.id === h.id)))
    return {
      title: `Go by ${via(best)}`,
      body: `${saved >= 2 ? `It saves ${saved} minutes on the usual way` : saved <= -2 ? `It takes ${-saved} minutes more than the usual way, but it is calmer` : 'It takes about as long as the usual way'}${avoided ? ` and misses ${shortPlace(avoided.title)}` : ''}.`,
    }
  }
  const delay = delayOf(best, usualMinutes)
  const h = worst(best.hazards)
  if (!h || (delay < 3 && worryOf(best.hazards) < 3)) return { title: 'The usual way is clear', body: `Nothing serious is reported on ${via(best)}. Expect ${formatMinutes(best.minutes)}, about the same as a normal day.` }
  return { title: `Stay on ${via(best)}`, body: `${shortPlace(h.title) === via(best) ? 'It is slower than usual' : `${shortPlace(h.title)} slows it down`}, but every other way we tried is longer or worse. Expect ${formatMinutes(best.minutes)}${delay >= 2 ? `, ${delay} more than usual` : ''}.` }
}

function tips({ routes, trip, leave, modes }: TripPlan, modeText: Words, modeRules: Limits): RouteTip[] {
  const [best] = routes
  const found: RouteTip[] = []
  const hoursFrom = (n: number) => (n === 0 ? 'now' : `in ${n} ${n === 1 ? 'hour' : 'hours'}`)
  const own = leave.find((l) => l.hours === trip.leaveIn)

  const better = betterTime(leave, trip.leaveIn)
  if (better && own) {
    found.push({
      id: 'time', kind: 'time', title: better.hours === 0 ? 'Leave now instead' : `Leave ${hoursFrom(better.hours)} instead`,
      body: own.passable ? `The same trip should take ${formatMinutes(better.minutes)}, which is ${Math.round(own.minutes - better.minutes)} minutes less.` : `The water should be low enough by then. Expect ${formatMinutes(better.minutes)}.`,
      act: { label: better.hours === 0 ? 'Plan for now' : `Plan for ${better.hours} h from now`, change: { leaveIn: better.hours } },
    })
  }
  // A trip that is fine now and will not be later.
  const worse = own?.passable && leave.find((l) => l.hours > trip.leaveIn && (!l.passable || l.minutes - own.minutes >= 8))
  if (worse && own && !better) {
    found.push({
      id: 'hurry', kind: 'time', title: 'Do not leave it too late',
      body: `${worse.because ? `${shortPlace(worse.because)} looks worse by then. ` : ''}${worse.passable ? `Leaving ${hoursFrom(worse.hours)} could take ${formatMinutes(worse.minutes)}` : `By ${worse.hours} ${worse.hours === 1 ? 'hour' : 'hours'} from now there may be no safe way`}.`,
    })
  }

  // Anyone can hail a rickshaw or board a bus. Only a driver can swap to another vehicle of their own.
  const drives = trip.by === 'car' || trip.by === 'motorbike'
  const open = travelModes.filter((m) => m !== trip.by && (drives || (m !== 'car' && m !== 'motorbike')) && !(m === 'walk' && (modes.walk?.minutes ?? 999) > 45))
  const others = open.flatMap((by) => (modes[by]?.passable ? [{ by, minutes: modes[by].minutes }] : [])).sort((a, b) => a.minutes - b.minutes)
  const quicker = others[0]
  const stuck = !best || !best.passable
  // Someone out for a short walk did not ask for a rickshaw.
  const content = trip.by === 'walk' && best && best.minutes <= 45
  if (quicker && (stuck || (!content && best.minutes - quicker.minutes >= Math.max(8, best.minutes * 0.2)))) {
    found.push({
      id: 'method', kind: 'method', title: stuck ? `Going ${modeText[quicker.by].by} would work` : `Going ${modeText[quicker.by].by} is quicker`,
      body: stuck ? `There is a way through that takes ${formatMinutes(quicker.minutes)}.` : `It should take ${formatMinutes(quicker.minutes)}, ${Math.round(best.minutes - quicker.minutes)} minutes less${trip.by === 'bus' ? ', but it costs more' : ''}.`,
      act: { label: `Plan ${modeText[quicker.by].by}`, change: { by: quicker.by } },
    })
  }

  const water = best?.passable ? wet(best) : []
  if (water.length) {
    const deep = [...water].sort((a, b) => (b.depthCm ?? 0) - (a.depthCm ?? 0))[0]!
    const limit = modeRules[trip.by].wadeCm
    found.push({
      id: 'care', kind: 'care', title: `Take care at ${[...new Set(water.map((h) => shortPlace(h.title)))].slice(0, 2).join(' and ')}`,
      body: `Expect ${water.length > 1 ? 'up to ' : ''}about ${deep.depthCm} cm of water after ${formatMinutes(deep.atMinute)}. ${deep.level === 'high' ? `That is close to the ${limit} cm limit ${trip.by === 'walk' ? 'on foot' : `for a ${modeText[trip.by].label.toLowerCase()}`}. ` : ''}${trip.by === 'walk' ? 'Stay on raised ground, because water hides open manholes.' : trip.by === 'bus' ? 'The bus may slow down or wait there.' : 'Go slowly, keep to the middle, and turn back if you cannot see the road.'}`,
    })
  }
  return found.slice(0, 3)
}

/** Simulated reading. Every sentence comes from the plan on screen, so new readings and reports change it. */
export function readRouteWith(words: Words, limits: Limits, plan: TripPlan): RouteReading {
  const best = plan.routes[0]
  // Forecasts and long trips leave more room for surprises.
  const confidence = Math.max(0.55, 0.93 - plan.trip.leaveIn * 0.07 - Math.min(0.12, (best?.km ?? 0) * 0.004) - (best && !best.passable ? 0.04 : 0))
  return { ...summary(plan, words, limits), tips: tips(plan, words, limits), confidence }
}

/** What the advice is worked out from. The lines on the map and the turns stay here: they are long, and nobody needs them for it. */
export const planToSend = ({ trip, routes, usualMinutes, leave, modes }: TripPlan) => ({
  trip: { by: trip.by, leaveIn: trip.leaveIn },
  routes: routes.map(({ id, minutes, km, via, passable, tags, hazards }) => ({
    id, minutes, km, via, passable, tags,
    hazards: hazards.map(({ id, kind, level, title, atMinute, adds, depthCm, blocks }) => ({ id, kind, level, title, atMinute, adds, depthCm, blocks })),
  })),
  usualMinutes, leave, modes,
})
