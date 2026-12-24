import type { LucideIcon } from 'lucide-react'
import { BriefcaseBusiness, GraduationCap, Plane } from 'lucide-react'
import type { Place, TravelMode } from '@/domain/commute'
import { needPlace } from './destinations'

/** Everyday trips that show the planner at work before anyone types. */
export const sampleTrips: { id: string; who: string; icon: LucideIcon; from: Place; to: Place; by: TravelMode }[] = [
  { id: 'student', who: 'Student', icon: GraduationCap, from: needPlace('area-korangi'), to: needPlace('indus-valley-school-of-art'), by: 'car' },
  { id: 'office', who: 'Office worker', icon: BriefcaseBusiness, from: needPlace('area-landhi'), to: needPlace('i-i-chundrigar-road-habib-bank-plaza'), by: 'motorbike' },
  { id: 'airport', who: 'Airport run', icon: Plane, from: needPlace('area-dha-phase-6'), to: needPlace('jinnah-international-airport'), by: 'car' },
]
