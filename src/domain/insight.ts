import type { LayerId, When } from './city'
import type { LatLng } from './geo'
import type { Severity } from './types'

/** Something a model noticed across many reports and readings. The screens depend only on this shape. */
export interface Insight {
  id: string
  title: string
  body: string
  level: Severity
  /** 0 to 1. */
  confidence: number
  /** What it was worked out from, so a person can check it. */
  reportIds: string[]
  signalIds: string[]
  /** The view that proves the point. */
  show: { layers: LayerId[]; when: When; points: LatLng[] }
}
