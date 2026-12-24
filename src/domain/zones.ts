import type { District, DistrictId, Zone } from './city'
import type { DepartmentId } from './types'

/** Changing which office covers which district. Every function returns a new list. */

/** Gives a district to one office. Whichever office of the same department had it loses it. */
export const giveDistrict = (zones: Zone[], zoneId: string, district: DistrictId): Zone[] => {
  const owner = zones.find((z) => z.id === zoneId)
  if (!owner) return zones
  return zones.map((z) => (z.id === zoneId ? (z.districts.includes(district) ? z : { ...z, districts: [...z.districts, district] }) : z.departmentId === owner.departmentId && z.districts.includes(district) ? { ...z, districts: z.districts.filter((d) => d !== district) } : z))
}

export const renameZone = (zones: Zone[], zoneId: string, name: string) => zones.map((z) => (z.id === zoneId ? { ...z, name } : z))

export function addZone(zones: Zone[], departmentId: DepartmentId, name: string): { zones: Zone[]; id: string } {
  let n = 1
  while (zones.some((z) => z.id === `${departmentId}-new-${n}`)) n++
  const id = `${departmentId}-new-${n}`
  return { id, zones: [...zones, { id, departmentId, name, districts: [] }] }
}

/** Closes an office. Its districts, and later its officers, go to another one. */
export const mergeZone = (zones: Zone[], from: string, into: string): Zone[] => {
  const gone = zones.find((z) => z.id === from)
  if (!gone || from === into) return zones
  return zones.filter((z) => z.id !== from).map((z) => (z.id === into ? { ...z, districts: [...z.districts, ...gone.districts.filter((d) => !z.districts.includes(d))] } : z))
}

export interface ZoneProblems {
  /** Districts no office covers. Their reports would reach nobody. */
  gaps: DistrictId[]
  /** Districts two offices cover. */
  overlaps: DistrictId[]
  /** Offices with nothing to look after. */
  empty: Zone[]
  /** Two offices nobody could tell apart. */
  sameName: string[]
}

export function zoneProblems(zones: Zone[], departmentId: DepartmentId, districts: Pick<District, 'id'>[]): ZoneProblems {
  const own = zones.filter((z) => z.departmentId === departmentId)
  const count = (id: DistrictId) => own.filter((z) => z.districts.includes(id)).length
  const names = own.map((z) => z.name.trim().toLowerCase())
  return {
    gaps: districts.filter((d) => count(d.id) === 0).map((d) => d.id),
    overlaps: districts.filter((d) => count(d.id) > 1).map((d) => d.id),
    empty: own.filter((z) => !z.districts.length),
    sameName: own.filter((z, i) => !z.name.trim() || names.indexOf(names[i]!) !== i).map((z) => z.name),
  }
}
export const zonesReady = (p: ZoneProblems) => !p.gaps.length && !p.overlaps.length && !p.empty.length && !p.sameName.length

export interface ZoneChange {
  label: string
  before: string
  after: string
}

/** What moved, in words, for the audit log and the question before saving. */
export function zoneChanges(before: Zone[], after: Zone[], districts: Pick<District, 'id' | 'name'>[]): ZoneChange[] {
  const names = (z: Zone | undefined) => (z?.districts.length ? districts.filter((d) => z.districts.includes(d.id)).map((d) => d.name).join(', ') : 'No district')
  const ids = [...new Set([...before, ...after].map((z) => z.id))]
  return ids.flatMap((id) => {
    const [was, is] = [before.find((z) => z.id === id), after.find((z) => z.id === id)]
    if (!was) return [{ label: is!.name, before: 'New office', after: names(is) }]
    if (!is) return [{ label: was.name, before: names(was), after: 'Closed' }]
    return [
      ...(was.name !== is.name ? [{ label: 'Name', before: was.name, after: is.name }] : []),
      ...(names(was) !== names(is) ? [{ label: is.name, before: names(was), after: names(is) }] : []),
    ]
  })
}
