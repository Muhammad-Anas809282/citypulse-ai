import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { shapeAt, type Shape } from '@/app/screens'
import { locate } from '@/config/navigation'
import { cn } from '@/lib/cn'
import { useUi } from '@/store/ui'
import { MapScreenWaiting } from '../map/MapScreenWaiting'
import { Skeleton } from '../ui/Feedback'

const Head = () => <><Skeleton className="h-9 w-56 max-w-[70%]" /><Skeleton className="h-5 w-full max-w-lg" /></>
const Block = ({ className, children }: { className?: string; children?: ReactNode }) => <div className={cn('grid content-start gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5', className)}>{children}</div>
const Lines = ({ n = 3 }: { n?: number }) => <>{Array.from({ length: n }, (_, i) => <Skeleton key={i} className={cn('h-4', i === n - 1 && 'w-2/3')} />)}</>
const Row = () => <div className="flex items-center gap-3"><Skeleton className="size-10 shrink-0" /><div className="grid flex-1 gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3.5 w-1/3" /></div></div>

const bodies: Record<Exclude<Shape, 'map'>, ReactNode> = {
  plain: <Block><Lines n={6} /></Block>,
  list: <><Skeleton className="h-11 w-full max-w-md" />{[1, 2, 3].map((i) => <Block key={i}><Row /><Lines n={2} /></Block>)}</>,
  board: <><div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-28 rounded-lg" />)}</div><div className="grid gap-5 md:grid-cols-2"><Block className="h-64"><Row /><Row /><Row /></Block><Block className="h-64"><Row /><Row /><Row /></Block></div></>,
  table: <><Skeleton className="h-11 w-full max-w-md" /><Block>{[1, 2, 3, 4, 5].map((i) => <Row key={i} />)}</Block></>,
  form: <Block className="max-w-3xl"><Skeleton className="h-4 w-24" /><Skeleton className="h-11" /><Skeleton className="h-4 w-24" /><Skeleton className="h-28" /><Skeleton className="h-11 w-36" /></Block>,
  detail: <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]"><Block><Skeleton className="h-56" /><Lines n={4} /></Block><Block><Row /><Row /></Block></div>,
}

/** Holds the place of the screen that is on its way, in roughly its own shape, so little moves when it lands. */
export function ScreenFallback() {
  const { pathname } = useLocation()
  const shape = shapeAt(pathname)
  if (shape === 'map') return <MapScreenWaiting />
  const name = locate(pathname).label
  return <div role="status" aria-label={name ? `Loading ${name}` : 'Loading'} className="grid gap-4"><Head />{bodies[shape]}</div>
}

/** The frame itself, on a first visit: the menu's place, the top bar's place and the screen inside. */
export function FrameFallback() {
  const collapsed = useUi((s) => s.sidebarCollapsed)
  const { pathname } = useLocation()
  const full = shapeAt(pathname) === 'map'
  return (
    <div className={cn('flex min-h-dvh flex-col md:pl-18', !collapsed && 'lg:pl-66', full && 'max-lg:h-dvh')}>
      <div aria-hidden className={cn('fixed inset-y-0 left-0 w-18 bg-side max-md:hidden', !collapsed && 'lg:w-66')} />
      <div aria-hidden className="h-16 shrink-0 border-b border-line bg-canvas" />
      <div className={cn('w-full flex-1', full ? 'max-lg:min-h-0' : 'px-4 py-6 sm:px-6 sm:py-8')}><div className={cn(full ? 'max-lg:h-full' : 'mx-auto max-w-6xl')}><ScreenFallback /></div></div>
    </div>
  )
}

/** Sign-in, set-up and the page about the demo: a short, narrow page in the middle. */
export const PageFallback = () => (
  <div role="status" aria-label="Loading" className="mx-auto grid min-h-dvh max-w-md content-center gap-4 px-4"><Head />{bodies.form}</div>
)
