import { useState } from 'react'
import { inKarachi, type LatLng } from '@/domain/geo'

export type LocationProblem = 'denied' | 'missing' | 'slow' | 'outside'
const problems: Record<number, LocationProblem> = { 1: 'denied', 2: 'missing', 3: 'slow' }

/** Asks the device where it is. Screens choose their own words for each problem. */
export function useMyLocation({ onFound, onProblem }: { onFound: (here: LatLng) => void; onProblem: (problem: LocationProblem) => void }) {
  const [finding, setFinding] = useState(false)
  const find = () => {
    if (!('geolocation' in navigator)) return onProblem('missing')
    setFinding(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setFinding(false)
        const here: LatLng = [coords.latitude, coords.longitude]
        if (inKarachi(here)) onFound(here)
        else onProblem('outside')
      },
      (error) => {
        setFinding(false)
        onProblem(problems[error.code] ?? 'missing')
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }
  return { find, finding }
}
