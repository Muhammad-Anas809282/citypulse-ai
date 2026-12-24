import { Check, Circle, Diamond, OctagonAlert, Sparkles, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { Children, type ReactNode } from 'react'
import { severityMeta, statusMeta } from '@/domain/report'
import type { ReportStatus, Severity } from '@/domain/types'
import { cn } from '@/lib/cn'
import { isLive } from '@/lib/mode'

export type Tone = 'neutral' | 'primary' | 'ai' | 'success' | 'info' | Severity

const tones: Record<Tone, string> = {
  neutral: 'bg-sunken text-ink-2',
  primary: 'bg-primary-soft text-primary-ink',
  ai: 'bg-ai-soft text-ai-ink',
  success: 'bg-success-soft text-success-ink',
  info: 'bg-info-soft text-info-ink',
  low: 'bg-low-soft text-low-ink',
  moderate: 'bg-moderate-soft text-moderate-ink',
  high: 'bg-high-soft text-high-ink',
  // Solid on purpose: critical has to win a glance across a long list.
  critical: 'bg-critical text-on-critical',
}

export function Badge({ tone = 'neutral', icon: Icon, children, className }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1 rounded-sm px-2 text-caption font-semibold whitespace-nowrap', tones[tone], className)}>
      {Icon && <Icon size={14} aria-hidden className="-ml-0.5" />}
      {children}
    </span>
  )
}

/** Each level has its own shape as well as colour, so it survives colour blindness and greyscale print. */
export const severityIcon: Record<Severity, LucideIcon> = {
  low: Circle,
  moderate: Diamond,
  high: TriangleAlert,
  critical: OctagonAlert,
}

/** The shape alone, where the level is already written beside it. */
export function SeverityMark({ level }: { level: Severity }) {
  const Icon = severityIcon[level]
  return <span className={cn('grid size-10 shrink-0 place-items-center rounded-md', tones[level])}><Icon size={20} aria-hidden /></span>
}

export const SeverityBadge = ({ level }: { level: Severity }) => (
  <Badge tone={level} icon={severityIcon[level]}>{severityMeta[level].label}</Badge>
)

const RING = 2 * Math.PI * 6

/** A ring that fills as the report moves from submitted to confirmed. */
export function StatusRing({ status, size = 16 }: { status: ReportStatus; size?: number }) {
  const { progress } = statusMeta[status]
  const done = status === 'resolved' || status === 'confirmed'
  if (done || status === 'rejected') {
    const Icon = done ? Check : X
    return (
      <span style={{ width: size, height: size }} className={cn('grid shrink-0 place-items-center rounded-full', status === 'confirmed' ? 'bg-success text-surface' : done ? 'border-2 border-success text-success' : 'bg-low text-surface')}>
        <Icon size={size * 0.62} strokeWidth={4} aria-hidden />
      </span>
    )
  }
  return (
    <svg viewBox="0 0 16 16" width={size} height={size} fill="none" strokeWidth="2.5" aria-hidden className="shrink-0 -rotate-90">
      <circle cx="8" cy="8" r="6" className="stroke-line-strong" strokeOpacity={0.45} strokeDasharray={progress === 0 ? '2 1.77' : undefined} />
      {progress > 0 && <circle cx="8" cy="8" r="6" className="stroke-primary" strokeDasharray={`${progress * RING} ${RING}`} />}
    </svg>
  )
}

export const StatusBadge = ({ status }: { status: ReportStatus }) => (
  <span className="inline-flex h-6 items-center gap-1.5 text-small font-semibold whitespace-nowrap text-ink">
    <StatusRing status={status} />
    {statusMeta[status].label}
  </span>
)

/** A live build simulates nothing, so its tags leave that word out. */
const unsimulated = (children: ReactNode) => Children.map(children, (c) => (typeof c === 'string' ? c.replace(/^Simulated (.)/, (_, first: string) => first.toUpperCase()) : c))

/** Goes on anything a model would produce. In the demo every AI result is simulated, and says so. */
export const AiTag = ({ children = 'Simulated AI' }: { children?: ReactNode }) => (
  <Badge tone="ai" icon={Sparkles}>{isLive ? unsimulated(children) : children}</Badge>
)

/** Goes on mock city information, of which a live build has none. */
export const DemoTag = ({ children = 'Demo data' }: { children?: ReactNode }) => (isLive ? null :
  <span className="inline-flex h-6 items-center rounded-sm border border-dashed border-line-strong px-2 text-caption font-semibold whitespace-nowrap text-ink-2">{children}</span>
)
