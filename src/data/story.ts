import type { LatLng } from '@/domain/geo'
import type { DrawnMedia, Role } from '@/domain/types'
import { DEMO_CITIZEN_ID } from './community'
import { DEMO_ADMIN_ID } from './platform'
import { officialFor } from './staff'

/** What the guided demo reports, and who plays in it. Chosen so that every later step has something real to find. */

export const storyReport: { photo: Omit<DrawnMedia, 'id'>; body: string; area: string; place: string; position: LatLng } = {
  photo: { kind: 'image', scene: 'manhole', light: 'day', seed: 283, alt: 'Open manhole in the bus lane, marked with a tyre and a red cloth' },
  body: 'The manhole cover is gone and the hole is in the bus lane. You cannot see it at night. A school van nearly went in just now.',
  area: 'Gulshan-e-Iqbal',
  place: 'On University Road, 400 m past NIPA',
  position: [24.91556, 67.09378],
}

export const cast: Record<Role, string> = { citizen: DEMO_CITIZEN_ID, official: officialFor('kmc').id, admin: DEMO_ADMIN_ID }

/** Ayesha's saved walk to school, which passes the manhole. */
export const storyCommuteId = 'school'
