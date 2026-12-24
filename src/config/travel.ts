import { BriefcaseBusiness, Bus, Car, Footprints, GraduationCap, Hospital, House, Landmark, LocateFixed, MapPin, MapPinned, Motorbike, Plane, ShoppingBag, type LucideIcon } from 'lucide-react'
import { Rickshaw } from '@/components/ui/Rickshaw'
import type { CommuteKind, PlaceKind, TravelMode } from '@/domain/commute'

/** Names and symbols for ways of travelling and kinds of place, wherever they appear. */

export const modeText: Record<TravelMode, { label: string; by: string; tooDeep: string; icon: LucideIcon }> = {
  car: { label: 'Car', by: 'by car', tooDeep: 'too deep for a car', icon: Car },
  motorbike: { label: 'Motorbike', by: 'by motorbike', tooDeep: 'too deep for a motorbike', icon: Motorbike },
  rickshaw: { label: 'Rickshaw', by: 'by rickshaw', tooDeep: 'too deep for a rickshaw', icon: Rickshaw },
  bus: { label: 'Bus', by: 'by bus', tooDeep: 'too deep for a bus', icon: Bus },
  walk: { label: 'Walk', by: 'on foot', tooDeep: 'too deep to walk through', icon: Footprints },
}

export const placeIcon: Record<PlaceKind, LucideIcon> = {
  home: House, study: GraduationCap, work: BriefcaseBusiness, health: Hospital, travel: Plane, shop: ShoppingBag, landmark: Landmark, area: MapPinned, pin: MapPin, me: LocateFixed,
}

export const commuteKinds: { value: CommuteKind; label: string; icon: LucideIcon }[] = [
  { value: 'work', label: 'Work', icon: BriefcaseBusiness },
  { value: 'study', label: 'Study', icon: GraduationCap },
  { value: 'home', label: 'Home', icon: House },
  { value: 'other', label: 'Other', icon: MapPin },
]
export const commuteIcon = (kind: CommuteKind) => commuteKinds.find((k) => k.value === kind)!.icon
