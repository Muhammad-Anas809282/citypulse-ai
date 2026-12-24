import { ArrowRight, Clock, Repeat, TriangleAlert, Waves, type LucideIcon } from 'lucide-react'
import type { RouteTip } from '@/domain/commute'
import { cn } from '@/lib/cn'
import { useTrip } from '@/store/trip'
import { AiTag, Button, Skeleton } from '../ui'

const tipIcon: Record<RouteTip['kind'], LucideIcon> = { water: Waves, time: Clock, method: Repeat, care: TriangleAlert }

/** What the AI makes of the trip, in the words of someone who knows the roads. */
export function RouteReadingCard() {
  const { reading, plan, status, unread, change, readAgain } = useTrip()
  if (!plan || status === 'error') return null
  if (unread) {
    return (
      <section aria-label="AI route analysis" role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-ai-soft p-4">
        <p className="min-w-48 flex-1 text-body text-ink-2">The AI did not answer. The routes and their hazards are complete without it.</p>
        <Button variant="secondary" size="sm" onClick={() => void readAgain()}>Try again</Button>
      </section>
    )
  }
  return (
    <section aria-label="AI route analysis" aria-live="polite" aria-busy={!reading} className="rounded-lg bg-ai-soft p-4">
      <AiTag />
      {reading ? <h3 className="mt-2 text-h3">{reading.title}</h3> : <Skeleton className="mt-2 h-6 w-44" />}
      {reading ? (
        <>
          <p className="mt-1 text-body text-ink-2">{reading.body}</p>
          {reading.tips.length > 0 && (
            <ul className="mt-3 grid gap-3 border-t border-ai/25 pt-3">
              {reading.tips.map((tip) => {
                const Icon = tipIcon[tip.kind]
                return (
                  <li key={tip.id} className="flex items-start gap-2.5">
                    <Icon size={17} aria-hidden className={cn('mt-0.5 shrink-0', tip.kind === 'care' ? 'text-high' : 'text-ai')} />
                    <div className="min-w-0 flex-1">
                      <h4 className="text-body leading-snug font-semibold">{tip.title}</h4>
                      <p className="mt-0.5 text-small text-ink-2">{tip.body}</p>
                      {tip.act && <Button variant="secondary" size="sm" trailingIcon={ArrowRight} className="mt-2" onClick={() => change(tip.act!.change)}>{tip.act.label}</Button>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="mt-3 text-small text-ink-3">{Math.round(reading.confidence * 100)}% sure, from road readings and citizen reports.</p>
        </>
      ) : (
        <div className="mt-3 grid gap-2"><Skeleton className="h-4" /><Skeleton className="h-4 w-4/5" /><span className="sr-only">Reading the routes</span></div>
      )}
    </section>
  )
}
