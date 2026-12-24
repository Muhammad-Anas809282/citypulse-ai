import type { Map as LeafletMap } from 'leaflet'
import { ChevronUp } from 'lucide-react'
import { animate, motion, useDragControls, useMotionValue, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { cn } from '@/lib/cn'
import { ease, time } from '@/lib/motion'
import { nextHeight, restAt, stepHeight, stopsIn, type SheetHeight } from '@/lib/snap'
import { useMedia, widths } from '@/lib/useMedia'
import { LOOKED, setCover } from './openCityMap'

export interface MapSheet {
  height: SheetHeight
  setHeight: (height: SheetHeight) => void
  /** Steps aside so a chosen place can be seen. Does nothing on a desktop, where nothing is covered. */
  showMap: () => void
}

/** Where the panel of a map screen rests on a phone. Kept by the page, so choosing something can move it. */
export function useMapSheet(first: SheetHeight = 'half'): MapSheet {
  const [height, setHeight] = useState(first)
  const showMap = useCallback(() => setHeight('low'), [])
  return useMemo(() => ({ height, setHeight, showMap }), [height, showMap])
}

const said: Record<SheetHeight, string> = { low: 'nearly closed', half: 'half open', full: 'fully open' }

interface MapScreenProps {
  title: string
  /** Beside the title: usually a DemoTag. */
  tag?: ReactNode
  /** One line under the title on phones, so the sheet says what is in it before it is opened. */
  summary?: ReactNode
  /** Names the panel for screen readers. */
  label: string
  sheet: MapSheet
  map: LeafletMap | null
  /** The map itself, a CityMap that fills its box. */
  canvas: ReactNode
  /** The panel. */
  children: ReactNode
  /** Stays in view under the panel. */
  footer?: ReactNode
  /** Puts the sheet aside altogether, while a place is being chosen on the map. */
  away?: boolean
  panelRef?: Ref<HTMLElement>
  className?: string
}

/**
 * A map with a panel. Side by side on a desktop. On anything smaller the map fills the screen and the same panel
 * becomes a sheet over it, with three resting heights. It is one element at every width, so turning a tablet or
 * resizing a window loses nothing that was typed, opened or scrolled.
 */
export function MapScreen({ title, tag, summary, label, sheet, map, canvas, children, footer, away = false, panelRef, className }: MapScreenProps) {
  const desktop = useMedia(widths.desktop)
  const reduced = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState(0)
  const stops = useMemo(() => stopsIn(space), [space])
  const y = useMotionValue(0)
  const drag = useDragControls()
  const { height, setHeight } = sheet
  const [dragging, setDragging] = useState(false)
  // While it moves under a finger, everything it might uncover is there.
  const shown = dragging ? 'full' : height
  const rest = away ? space : stops[height]

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => setSpace(Math.round(entry!.contentRect.height)))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  // The first placing is instant and before anything is painted. After that the sheet travels.
  const placed = useRef(false)
  useLayoutEffect(() => {
    if (desktop) {
      placed.current = false
      y.set(0)
      return
    }
    if (!space) return
    if (!placed.current || reduced) {
      y.set(rest)
      placed.current = true
      return
    }
    const move = animate(y, rest, { duration: time.usual, ease: ease.drawer })
    return () => move.stop()
  }, [desktop, rest, space, reduced, y])

  // The camera, popups, buttons and the map credit all stay clear of the part that is covered.
  const cover = desktop || !space || away ? 0 : Math.round(space - Math.max(stops[height], stops.half === stops.full ? stops.low : stops.half))
  const framed = useRef<LeafletMap | null>(null)
  useEffect(() => {
    if (!map || !space) return
    if (framed.current === map) {
      // Told once the sheet has arrived: moving the map and its markers at the same time would make both stutter.
      const later = setTimeout(() => setCover(map, cover), time.usual * 1000)
      return () => clearTimeout(later)
    }
    setCover(map, cover)
    // The map framed the city before it knew about the sheet. Lift that first view once, into the part that shows.
    if (cover) map.panBy([0, cover / 2], { animate: false })
    framed.current = map
  }, [map, cover, space])
  // Moving the camera means there is something to see, so a sheet that hides the whole map makes way.
  useEffect(() => {
    if (!map || desktop) return
    const make = () => { if (height === 'full') setHeight('half') }
    map.on(LOOKED, make)
    return () => {
      map.off(LOOKED, make)
    }
  }, [map, desktop, height, setHeight])

  const onKey = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowUp' ? stepHeight(height, 1) : e.key === 'ArrowDown' ? stepHeight(height, -1) : e.key === 'Home' ? 'full' : e.key === 'End' ? 'low' : null
    if (!to) return
    e.preventDefault()
    setHeight(to)
  }

  return (
    <div ref={box} className={cn('max-lg:relative max-lg:isolate max-lg:h-full max-lg:overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]', className)}>
      <div className="max-lg:absolute max-lg:inset-0 lg:h-[calc(100dvh-4rem-var(--bar))] *:h-full">{canvas}</div>
      <motion.aside
        ref={panelRef}
        tabIndex={-1}
        aria-label={label}
        // It is as tall as the map box, and the part below the edge is padding. So the list and the footer always end in view.
        style={desktop ? undefined : { y, paddingBottom: space ? stops[shown] : 0 }}
        drag={desktop ? false : 'y'}
        dragControls={drag}
        dragListener={false}
        dragConstraints={{ top: stops.full, bottom: stops.low }}
        dragElastic={{ top: 0.02, bottom: 0.12 }}
        dragMomentum={false}
        onDragStart={() => setDragging(true)}
        onDragEnd={(_, { velocity }) => {
          setDragging(false)
          const to = restAt(y.get(), velocity.y / 1000, stops)
          setHeight(to)
          // Let go close to where it already was: the height does not change, so send it back from here.
          if (to === height) animate(y, stops[to], { duration: reduced ? 0 : time.usual, ease: ease.drawer })
        }}
        inert={away || undefined}
        className={cn(
          'flex flex-col bg-surface outline-none',
          'max-lg:absolute max-lg:inset-x-0 max-lg:top-0 max-lg:z-10 max-lg:h-full max-lg:rounded-t-xl max-lg:border-t max-lg:border-line max-lg:shadow-float max-lg:will-change-transform md:max-lg:mx-auto md:max-lg:max-w-[44rem]',
          'border-line lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem-var(--bar))] lg:border-l',
        )}
      >
        {/* The head is the handle. It is the only part that drags, so a finger on the list always scrolls the list. */}
        <div onPointerDown={desktop ? undefined : (e) => drag.start(e)} className="relative shrink-0 px-4 pt-7 pb-3 select-none max-lg:cursor-grab max-lg:touch-none max-lg:active:cursor-grabbing sm:px-6 lg:px-5 lg:pt-5 lg:select-auto">
          <span aria-hidden className="absolute top-2.5 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-line-strong/60 lg:hidden" />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0"><h1 className="text-h2">{title}</h1>{summary && <p className="line-clamp-2 text-small text-ink-2 lg:hidden">{summary}</p>}</div>
            <div className="flex shrink-0 items-center gap-2">
              {tag}
              <button
                type="button"
                aria-label={`${label}, ${said[height]}`}
                aria-expanded={height !== 'low'}
                aria-describedby="sheet-keys"
                onClick={() => setHeight(nextHeight(height))}
                onKeyDown={onKey}
                className="grid size-11 place-items-center rounded-md text-ink-2 transition-[scale,background-color] duration-150 hover:bg-hover active:scale-[0.96] lg:hidden"
              >
                <ChevronUp size={22} aria-hidden className={cn('transition-transform duration-300 ease-out', height === 'full' && 'rotate-180')} />
              </button>
              <span id="sheet-keys" className="sr-only">Press to change its height, or use the up and down arrow keys.</span>
            </div>
          </div>
        </div>
        <div
          data-panel-list
          // A phone's keyboard covers the lower half, so typing needs the whole sheet.
          onFocus={(e) => { if (!desktop && e.target instanceof HTMLInputElement && /^(text|search|tel|number|time)$/.test(e.target.type)) setHeight('full') }}
          className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 sm:px-6 lg:px-5', !desktop && shown === 'low' && 'invisible')}
        >
          {children}
        </div>
        {footer && <div className={cn('shrink-0 border-t border-line bg-surface p-4 sm:px-6 lg:px-5', !desktop && shown === 'low' && 'invisible')}>{footer}</div>}
      </motion.aside>
    </div>
  )
}
