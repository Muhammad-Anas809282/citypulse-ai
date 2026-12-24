/**
 * Times on the wall clock of a place. Without a zone, this device's own clock is used, which is right for
 * whoever is holding it. A server stands somewhere else, so it names the zone.
 */
export const KARACHI_TIME = 'Asia/Karachi'

function partsIn(at: number, zone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(at)
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)!.value)
  return { year: read('year'), month: read('month') - 1, day: read('day'), hour: read('hour'), minute: read('minute'), second: read('second') }
}

/** How far a zone is ahead of UTC at one moment, in milliseconds. */
function aheadBy(at: number, zone: string): number {
  const p = partsIn(at, zone)
  return Date.UTC(p.year, p.month, p.day, p.hour, p.minute, p.second) - Math.floor(at / 1000) * 1000
}

/** The moment a clock shows `hour` and `minute`, today or some days from now. */
export function onClock(now: number, { days = 0, hour, minute = 0 }: { days?: number; hour: number; minute?: number }, zone?: string): number {
  if (!zone) {
    const at = new Date(now)
    at.setDate(at.getDate() + days)
    return at.setHours(hour, minute, 0, 0)
  }
  const today = partsIn(now, zone)
  const wall = Date.UTC(today.year, today.month, today.day + days, hour, minute)
  // Asked twice, because some places change their clocks between the two answers.
  return wall - aheadBy(wall - aheadBy(wall, zone), zone)
}

/** 0 is Sunday. */
export function weekdayOf(at: number, zone?: string): number {
  if (!zone) return new Date(at).getDay()
  const { year, month, day } = partsIn(at, zone)
  return new Date(Date.UTC(year, month, day)).getUTCDay()
}
