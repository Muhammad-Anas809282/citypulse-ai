import { useEffect } from 'react'
import { useNavigationType } from 'react-router'
import { landed } from '@/boot/landed'
import { locate } from '@/config/navigation'

const REGION = 'arrival'
/** Empty until a screen arrives. It must already be on the page then, or screen readers miss it. */
export const ArrivalRegion = () => <p id={REGION} role="status" className="sr-only" />

let arrivedAt: string | null = null

/**
 * Put beside a screen, inside its Suspense, so it acts when the screen is really there. A browser moves focus to the
 * top and reads the title when a page opens. Here pages change without that, so this does the same: it says the name of
 * the screen and moves focus to it. Focus that the new screen already took, such as into a search box, is left alone.
 */
export function Arrival({ pathname }: { pathname: string }) {
  const opened = useNavigationType() === 'POP'
  useEffect(landed, [])
  useEffect(() => {
    // The first page is the browser's own to announce.
    const known = arrivedAt === pathname || (arrivedAt === null && opened)
    arrivedAt = pathname
    if (known) return
    const region = document.getElementById(REGION)
    if (region) region.textContent = locate(pathname).label ?? document.title
    const main = document.getElementById('main')
    const at = document.activeElement
    if (at?.closest('[role=dialog][data-state=open], [data-guide]') || (at !== main && main?.contains(at))) return
    main?.focus({ preventScroll: true })
  }, [pathname, opened])
  return null
}
