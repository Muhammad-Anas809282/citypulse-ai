import { lazy, Suspense } from 'react'
import { Dialog, Skeleton } from '../ui'

const FlagForm = lazy(() => import('./FlagForm'))

/** Asks a person to look at a report or a comment. Nothing changes until they decide. */
export function FlagDialog({ open, onOpenChange, ...target }: { open: boolean; onOpenChange: (open: boolean) => void; kind: 'report' | 'comment'; targetId: string }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`What is wrong with this ${target.kind}?`} description="It stays up until a moderator has read it.">
      {open && <Suspense fallback={<Skeleton className="mb-5 h-56" />}><FlagForm {...target} close={() => onOpenChange(false)} /></Suspense>}
    </Dialog>
  )
}
