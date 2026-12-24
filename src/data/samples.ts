import type { LatLng } from '@/domain/geo'
import type { DrawnMedia } from '@/domain/types'

/** Ready-made evidence, so the demo works on a stage with no camera and no network. */
export interface Sample {
  id: string
  label: string
  media: Omit<DrawnMedia, 'id'>
  body: string
  area: string
  place: string
  position: LatLng
}

export const samples: Sample[] = [
  {
    id: 'manhole', label: 'Open manhole', area: 'Gulshan-e-Iqbal', place: 'NIPA Chowrangi, university side', position: [24.9181, 67.0975],
    media: { kind: 'image', scene: 'manhole', light: 'dusk', seed: 211, alt: 'Open manhole in the road at dusk, marked with a tyre and a red cloth' },
    body: 'The manhole cover is missing and it is in the middle of the lane. You cannot see it at night. A motorbike nearly went in just now.',
  },
  {
    id: 'waste', label: 'Garbage heap', area: 'PECHS', place: 'Tariq Road, behind the market', position: [24.8688, 67.0581],
    media: { kind: 'image', scene: 'waste', light: 'day', seed: 224, alt: 'Garbage bags piled around a full skip' },
    body: 'Kachra panch din se nahi uthaya gaya. School ke gate ke samne hai aur bohat badbu aa rahi hai.',
  },
  {
    id: 'sparks', label: 'Sparking wire', area: 'Landhi', place: 'Quaidabad, near the bus stop', position: [24.8556, 67.211],
    media: { kind: 'image', scene: 'sparks', light: 'night', seed: 237, alt: 'Sparks from damaged wires on a pole at night' },
    body: 'A wire on the pole is sparking and pieces are falling where children wait for the school van. Nobody is hurt yet.',
  },
  {
    id: 'flood', label: 'Flooded road', area: 'SITE', place: 'Siemens Chowrangi', position: [24.9034, 67.003],
    media: { kind: 'video', scene: 'flood', light: 'rain', seed: 249, duration: 12, alt: 'Rain falling on a flooded road with a stranded car' },
    body: 'سڑک پر گھٹنوں تک پانی کھڑا ہے اور گاڑیاں بند ہو رہی ہیں۔ بارش کے بعد نالہ بھی بھر گیا ہے۔',
  },
  {
    id: 'leak', label: 'Burst water line', area: 'Clifton', place: 'Teen Talwar, service road', position: [24.8341, 67.0332],
    media: { kind: 'image', scene: 'leak', light: 'day', seed: 256, alt: 'Water spraying from a broken road' },
    body: 'The main line has burst and clean water has been running into the drain since morning.',
  },
  {
    id: 'light', label: 'Dark street', area: 'Gulistan-e-Jauhar', place: 'Johar Chowrangi, Block 15 lane', position: [24.9082, 67.1347],
    media: { kind: 'image', scene: 'streetlight', light: 'night', seed: 268, alt: 'Dark lane with a person carrying a torch' },
    body: 'Gali ki batti do hafte se band hai. Raat ko andhera hota hai aur students yahan se guzarte hain.',
  },
]
