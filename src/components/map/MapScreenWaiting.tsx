import { cn } from '@/lib/cn'
import { Skeleton } from '../ui/Feedback'

/** The shape of a map screen while the map and its panel load. Apart from MapScreen, so showing it does not need the map library. */
export const MapScreenWaiting = ({ label = 'Loading the map', className }: { label?: string; className?: string }) => (
  <div role="status" aria-label={label} className={cn('max-lg:relative max-lg:h-full max-lg:overflow-hidden lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]', className)}>
    <Skeleton className="rounded-none max-lg:absolute max-lg:inset-0 max-lg:h-full lg:h-[calc(100dvh-4rem-var(--bar))]" />
    <div className="grid content-start gap-4 bg-surface p-5 max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:h-30 max-lg:overflow-hidden max-lg:rounded-t-xl max-lg:pt-8">
      <Skeleton className="h-8 w-40" /><Skeleton className="h-10" /><Skeleton className="h-24 w-48" /><Skeleton className="h-40" />
    </div>
  </div>
)
