import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Severity } from '@/domain/types'
import { severityMeta } from '@/domain/report'
import { cn } from '@/lib/cn'
import { severityIcon } from '../ui'

const tone: Record<Severity, string> = { low: 'text-low', moderate: 'text-moderate', high: 'text-high', critical: 'text-critical' }

/** A place in a list. Pressing it opens the same details as its marker, so the map never needs a mouse. */
export function PlaceRow({ level, title, detail, icon: Kind, selected, onPress }: { level: Severity; title: string; detail: ReactNode; icon?: LucideIcon; selected?: boolean; onPress: () => void }) {
  const Icon = severityIcon[level]
  return (
    <li>
      <button type="button" aria-pressed={selected} onClick={onPress} className={cn('flex min-h-12 w-full items-start gap-3 rounded-md px-2 py-2 text-left transition-colors duration-150 hover:bg-hover', selected && 'bg-primary-soft')}>
        <Icon size={17} strokeWidth={2.4} aria-hidden className={cn('mt-0.5 shrink-0', tone[level])} />
        <span className="min-w-0 flex-1">
          <span className="block text-body leading-snug font-semibold">{title}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-small text-ink-2">{Kind && <Kind size={14} aria-hidden className="shrink-0 text-ink-3" />}<span><span className="sr-only">{severityMeta[level].label}. </span>{detail}</span></span>
        </span>
      </button>
    </li>
  )
}
