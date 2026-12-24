import type { Place, PlaceKind } from '@/domain/commute'
import { nearest, type LatLng } from '@/domain/geo'
import { areaCentres, landmarks } from './places'

/** Where people in Karachi go. Positions from OpenStreetMap contributors (ODbL), to about a street's width. */

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const known: [kind: PlaceKind, name: string, area: string, position: LatLng][] = [
  ['study', 'University of Karachi', 'Gulshan-e-Iqbal', [24.9391, 67.1217]],
  ['study', 'NED University', 'Gulshan-e-Iqbal', [24.9327, 67.1134]],
  ['study', 'Sir Syed University', 'Gulshan-e-Iqbal', [24.9155, 67.0923]],
  ['study', 'IBA City Campus', 'Saddar', [24.8669, 67.0252]],
  ['study', 'Dow University, Ojha Campus', 'Gulistan-e-Jauhar', [24.9439, 67.142]],
  ['study', 'Dawood University', 'Saddar', [24.8789, 67.0475]],
  ['study', 'FAST University', 'Malir', [24.8569, 67.2646]],
  ['study', 'Habib University', 'Gulistan-e-Jauhar', [24.9051, 67.1386]],
  ['study', 'SZABIST', 'Clifton', [24.8207, 67.0314]],
  ['study', 'Iqra University, Defence View', 'PECHS', [24.8376, 67.081]],
  ['study', 'Lyari University', 'Lyari', [24.8682, 67.0058]],
  ['study', 'Indus Valley School of Art', 'Clifton', [24.8116, 67.0156]],
  ['work', 'I.I. Chundrigar Road, Habib Bank Plaza', 'Saddar', [24.8499, 67.0055]],
  ['work', 'Pakistan Stock Exchange', 'Saddar', [24.8476, 66.9982]],
  ['work', 'Merewether Tower', 'Saddar', [24.8489, 66.9974]],
  ['work', 'Export Processing Zone', 'Landhi', [24.8295, 67.2417]],
  ['work', 'Korangi Industrial Area', 'Korangi', [24.8381, 67.1214]],
  ['work', 'Expo Centre', 'Gulshan-e-Iqbal', [24.9009, 67.0777]],
  ['health', 'Aga Khan University Hospital', 'Gulshan-e-Iqbal', [24.8928, 67.0751]],
  ['health', 'Jinnah Hospital (JPMC)', 'Saddar', [24.8517, 67.0471]],
  ['health', 'Civil Hospital', 'Saddar', [24.8593, 67.0104]],
  ['health', 'Indus Hospital', 'Korangi', [24.8166, 67.1115]],
  ['health', 'Abbasi Shaheed Hospital', 'Nazimabad', [24.9205, 67.0298]],
  ['health', 'Liaquat National Hospital', 'Gulshan-e-Iqbal', [24.8905, 67.0676]],
  ['travel', 'Jinnah International Airport', 'Malir', [24.9013, 67.1677]],
  ['travel', 'Drigh Road station', 'Gulistan-e-Jauhar', [24.8863, 67.1262]],
  ['travel', 'Sohrab Goth bus terminal', 'Gulshan-e-Iqbal', [24.9451, 67.0857]],
  ['shop', 'Lucky One Mall', 'Gulshan-e-Iqbal', [24.9322, 67.0863]],
  ['shop', 'Dolmen Mall Clifton', 'Clifton', [24.802, 67.0302]],
  ['shop', 'Dolmen Mall Tariq Road', 'PECHS', [24.8768, 67.0627]],
  ['shop', 'Atrium Mall', 'Saddar', [24.8559, 67.0297]],
  ['landmark', 'National Stadium', 'Gulshan-e-Iqbal', [24.8953, 67.0816]],
  ['landmark', 'Mazar-e-Quaid', 'Saddar', [24.8747, 67.0393]],
  ['landmark', 'Karsaz', 'PECHS', [24.8747, 67.0962]],
  ['landmark', 'Water Pump Chowrangi', 'Nazimabad', [24.937, 67.0757]],
]

const also: Record<string, string> = {
  'University of Karachi': 'KU Karachi University', 'NED University': 'NEDUET', 'Sir Syed University': 'SSUET', 'IBA City Campus': 'Institute of Business Administration',
  'Aga Khan University Hospital': 'AKUH', 'Civil Hospital': 'Ruth Pfau', 'Jinnah International Airport': 'KHI flights', 'I.I. Chundrigar Road, Habib Bank Plaza': 'HBL Plaza', 'Pakistan Stock Exchange': 'PSX KSE',
}

export const places: Place[] = [
  ...known.map(([kind, name, area, position]) => ({ id: slug(name), name, area, position, kind, also: also[name] })),
  ...landmarks.map((l) => ({ id: slug(l.name), name: l.name, area: l.area, position: l.position, kind: 'landmark' as const })),
  ...Object.entries(areaCentres).map(([area, position]) => ({ id: `area-${slug(area)}`, name: area, area: 'Middle of the area', position, kind: 'area' as const })),
]

export const placeById = (id: string) => places.find((p) => p.id === id)
/** For demo data, where a missing place is a mistake in the code. */
export function needPlace(id: string): Place {
  const place = placeById(id)
  if (!place) throw new Error(`No place called ${id}`)
  return place
}

const spots = places.filter((p) => p.kind !== 'area')
const centres = Object.entries(areaCentres).map(([area, position]) => ({ area, position }))
/** Names any spot by what is close to it, so a pin reads like directions and not like numbers. */
export function placeAt(position: LatLng): Place {
  const close = nearest(spots, position)
  const area = nearest(centres, position)?.item.area ?? 'Karachi'
  const [lat, lng] = position.map((n) => n.toFixed(5))
  return { id: `pin-${lat}-${lng}`, name: close && close.metres < 1500 ? `Near ${close.item.name}` : `A spot in ${area}`, area, position, kind: 'pin' }
}
