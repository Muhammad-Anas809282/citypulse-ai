import { Car, TrafficCone, Waves, type LucideIcon } from 'lucide-react'
import { formatMinutes, type RouteHazard, type RouteOption } from '@/domain/commute'
import { severityMeta } from '@/domain/report'
import { cn } from '@/lib/cn'
import { severityIcon } from '../ui'

const kindIcon: Partial<Record<RouteHazard['kind'], LucideIcon>> = { water: Waves, traffic: Car, road: TrafficCone }

/** Symbols closer than this share of the bar would sit on top of each other. */
const CROWDED = 0.085

interface RouteRibbonProps {
  route: Pick<RouteOption, 'stretches' | 'minutes' | 'hazards' | 'passable'>
  /** Minutes the whole width stands for. Give several ribbons the same scale and their lengths compare. */
  scale: number
  active?: boolean
  /** Marks how far someone has come, in minutes. */
  at?: number
  /** Marks a normal day, in minutes. */
  usual?: number
  className?: string
}

/** A trip drawn as time: how long it takes, and where along the way the trouble is. */
export function RouteRibbon({ route, scale, active = true, at, usual, className }: RouteRibbonProps) {
  const share = (minutes: number) => `${(minutes / scale) * 100}%`
  // The worst symbols win the space.
  const marks: { h: RouteHazard; x: number }[] = []
  for (const h of [...route.hazards].sort((a, b) => Number(b.blocks) - Number(a.blocks) || Number(b.kind === 'water') - Number(a.kind === 'water') || b.adds - a.adds)) {
    const x = Math.min(h.atMinute / scale, route.minutes / scale - 0.02)
    if (marks.every((m) => Math.abs(m.x - x) > CROWDED)) marks.push({ h, x })
  }
  const label = `${formatMinutes(route.minutes)}. ${route.hazards.length ? route.hazards.map((h) => `${severityMeta[h.level].label} at ${formatMinutes(h.atMinute)}: ${h.title}`).join('. ') : 'No trouble on the way'}`
  return (
    <span role="img" aria-label={label} className={cn('relative block pt-5', !marks.length && 'pt-0', className)}>
      {marks.map(({ h, x }) => {
        const Icon = kindIcon[h.kind] ?? severityIcon[h.level]
        return <Icon key={h.id} size={15} strokeWidth={2.6} aria-hidden className={cn('absolute top-0 text-(--level)', `level-${h.level}`)} style={{ left: `clamp(0px, calc(${x * 100}% - 3px), calc(100% - 15px))` }} />
      })}
      <span className="relative block h-3">
        <span className="flex h-full gap-0.5 overflow-hidden rounded-full" style={{ width: share(route.minutes) }}>
          {route.stretches.map((s, i) => (
            <span
              key={i}
              style={{ flexGrow: Math.max(s.minutes, 0.01), flexBasis: 0 }}
              className={cn(
                'block min-w-[3px]',
                s.level ? `level-${s.level} bg-(--level)` : s.foot ? cn('ribbon-foot', active ? 'text-primary' : 'text-ink-3') : active ? 'bg-primary' : 'bg-ink-3/55',
              )}
            />
          ))}
        </span>
        {usual !== undefined && <span aria-hidden className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface" style={{ left: share(Math.min(usual, scale)) }} />}
        {at !== undefined && <span className="absolute top-1/2 size-5 -translate-1/2 rounded-full border-4 border-surface bg-ink shadow-card transition-[left] duration-300 ease-linear" style={{ left: share(Math.min(at, route.minutes)) }} />}
      </span>
    </span>
  )
}
