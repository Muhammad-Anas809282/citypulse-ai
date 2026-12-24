import { RefreshCw } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { identify, type PublicIdentity } from '@/domain/community'
import { cn } from '@/lib/cn'
import { ease } from '@/lib/motion'
import { fullTime, timeAgo, useNow } from '@/lib/time'
import { useCommunity } from '@/store/community'
import { useDirectory } from '@/store/directory'
import { useViewerId } from '@/store/session'
import { Avatar, Button, Card, EmptyState, Skeleton } from '../ui'

export const reportPath = (id: string) => `/citizen/incidents/${id}`
export const personPath = (id: string) => `/citizen/people/${id}`
export const areaPath = (area: string) => `/citizen/feed?area=${encodeURIComponent(area)}`

/** Stands in for the author while a guest previews a report. */
export const GUEST_AUTHOR = 'guest'

export function TimeAgo({ at, className }: { at: number; className?: string }) {
  const now = useNow()
  return <time dateTime={new Date(at).toISOString()} title={fullTime(at)} className={className}>{timeAgo(at, now)}</time>
}

/** The name neighbours may see. People who hide their name are shown by area, with no profile link. */
export function useIdentity(citizenId: string): PublicIdentity {
  const viewerId = useViewerId()
  const citizen = useCommunity((s) => s.citizens.find((c) => c.id === citizenId))
  if (citizenId === GUEST_AUTHOR) return { name: 'Your name', profileId: null }
  return identify(citizen, viewerId)
}

const profileHref = (id: string, viewerId: string | null) => (id === viewerId ? '/citizen/profile' : personPath(id))

export function PersonName({ id, className }: { id: string; className?: string }) {
  const viewerId = useViewerId()
  const { name, profileId } = useIdentity(id)
  if (!profileId) return <span className={cn('font-semibold', className)}>{name}</span>
  return <Link to={profileHref(profileId, viewerId)} className={cn('hit relative rounded-sm font-semibold hover:text-primary hover:underline hover:underline-offset-3', className)}>{name}</Link>
}

export function PersonAvatar({ id, size, className }: { id: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const { name, profileId } = useIdentity(id)
  return <Avatar name={profileId ? name : 'Resident'} size={size} className={cn(!profileId && 'bg-sunken text-ink-2', className)} />
}

/** A number that rolls to its new value when someone acts. */
export function Count({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('tabular relative inline-flex overflow-hidden', className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} initial={{ y: '90%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-90%', opacity: 0 }} transition={{ duration: 0.22, ease: ease.out }}>{value}</motion.span>
      </AnimatePresence>
    </span>
  )
}

export function CardSkeleton() {
  return (
    <Card>
      <div className="flex items-center gap-3"><Skeleton className="size-9 rounded-full" /><div className="grid flex-1 gap-2"><Skeleton className="w-36" /><Skeleton className="h-3 w-24" /></div></div>
      <Skeleton className="mt-5 h-6 w-3/4" />
      <Skeleton className="mt-3 w-full" />
      <Skeleton className="mt-4 h-auto w-full rounded-md [aspect-ratio:8/5]" />
    </Card>
  )
}

/** Waits for shared data, and offers a retry if it did not arrive. */
export function CommunityGate({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const { status, load } = useCommunity()
  const directory = useDirectory()
  if (status === 'error' || directory.status === 'error') {
    return (
      <Card>
        <EmptyState heading="h1" icon={RefreshCw} title="The feed did not load" action={<Button onClick={() => { void load(); void directory.load() }}>Try again</Button>}>
          Check your connection, then try again.
        </EmptyState>
      </Card>
    )
  }
  if (status !== 'ready' || directory.status !== 'ready') {
    return fallback ?? <div role="status" aria-label="Loading" className="mx-auto grid max-w-2xl gap-5"><CardSkeleton /><CardSkeleton /></div>
  }
  return children
}
