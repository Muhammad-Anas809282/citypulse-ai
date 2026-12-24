import { lazy, Suspense } from 'react'
import { Reveal } from '../motion/Reveal'
import { Skeleton } from '../ui'
import { Column, Part, PartTitle, WhenNear } from './parts'

const MapPreview = lazy(() => import('./MapPreview'))
const waiting = <Skeleton className="h-[42rem] rounded-xl" />

export function MapSection() {
  return (
    <Part id="map" label="City map" className="border-t border-line">
      <Column>
        <PartTitle title="Every problem on one map" from="left">Switch layers on and off, look three hours ahead, and press anything to see what is known about it. This is the platform’s real map, not a picture of it.</PartTitle>
        <Reveal from="below" className="mt-10"><WhenNear className="min-h-[42rem]" waiting={waiting}><Suspense fallback={waiting}><MapPreview /></Suspense></WhenNear></Reveal>
      </Column>
    </Part>
  )
}
